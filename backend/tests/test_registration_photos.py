from base64 import b64decode
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch

from fastapi import HTTPException, UploadFile
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from starlette.datastructures import Headers

from api import user as user_api
from core.database import Base
from model.database_models import RegistrationSession, User
from services.user_service import UserService


PNG = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jBagAAAAASUVORK5CYII=")


def photo(data=PNG):
    return UploadFile(
        BytesIO(data),
        filename="device-photo.jpeg",
        headers=Headers({"content-type": "image/png"}),
    )


class RegistrationPhotosTest(IsolatedAsyncioTestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.uploads = Path(directory.name)
        patcher = patch.object(user_api, "UPLOAD_DIR", directory.name)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.session_id = UserService.create_registration_session("9800000000", self.db)
        UserService.update_registration_step2(self.session_id, "Test Citizen", 30, "test@example.test", "", self.db)

    async def finish(self, *, back=PNG):
        return await user_api.register_step3(
            session_id=self.session_id, user_photo=photo(), citizenship_photo_front=photo(),
            citizenship_photo_back=photo(back), emergency_contact_name=None,
            emergency_contact_phone=None, blood_group=None, db=self.db,
        )

    def files(self):
        return sorted(path for path in self.uploads.rglob("*") if path.is_file())

    async def test_invalid_back_photo_keeps_session_ready_and_writes_nothing(self):
        with self.assertRaises(HTTPException) as failure:
            await self.finish(back=b"This is not a PNG")
        self.assertEqual(failure.exception.detail, "citizenship_photo_back must be a JPEG or PNG image")
        self.assertEqual(self.files(), [])
        self.assertEqual(self.db.get(RegistrationSession, self.session_id).step, 2)

    async def test_partial_file_write_is_removed_and_registration_can_be_retried(self):
        copy = user_api.shutil.copyfileobj
        writes = 0

        def interrupted(input_file, output_file):
            nonlocal writes
            writes += 1
            if writes == 2:
                output_file.write(b"partial")
                raise OSError("simulated disk error")
            copy(input_file, output_file)

        with patch.object(user_api.shutil, "copyfileobj", interrupted):
            with patch.object(user_api.logging.getLogger("bachao.api"), "exception"):
                with self.assertRaises(HTTPException) as failure:
                    await self.finish()
        self.assertEqual(failure.exception.status_code, 500)
        self.assertEqual(self.files(), [])
        self.assertIsNone(self.db.query(User).one_or_none())
        self.assertEqual(self.db.get(RegistrationSession, self.session_id).step, 2)

        result = await self.finish()
        self.assertTrue(result["access_token"])
        self.assertEqual(len(self.files()), 3)
        self.assertTrue(all(path.suffix == ".png" for path in self.files()))
        self.assertTrue(self.db.get(RegistrationSession, self.session_id).is_completed)
        self.assertEqual(result["user"]["id"], self.db.query(User).one().id)

    async def test_failed_commit_rolls_back_account_and_cleans_saved_files(self):
        with patch.object(self.db, "commit", side_effect=RuntimeError("simulated commit error")):
            with patch.object(user_api.logging.getLogger("bachao.api"), "exception"):
                with self.assertRaises(HTTPException):
                    await self.finish()
        self.assertEqual(self.files(), [])
        self.assertIsNone(self.db.query(User).one_or_none())
        self.assertEqual(self.db.get(RegistrationSession, self.session_id).step, 2)
