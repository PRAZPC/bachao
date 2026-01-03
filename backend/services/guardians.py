from typing import List
from backend.model.guardians import *

#demo
GUARDIANS: List[Guardian] = [
    Guardian(id="G1", name="Amit", tier=1, lat=27.6711, lng=85.3241),
    Guardian(id="G2", name="Sita", tier=2, lat=27.6708, lng=85.3239),
    Guardian(id="G3", name="Ramesh", tier=3, lat=27.6715, lng=85.3245),
]

def find_nearest_guardians(lat: float, lng: float, limit: int = 3) -> List[Guardian]:

    return [g for g in GUARDIANS if g.available][:limit]

def mark_guardian_accepted(guardian_id: str):
    for g in GUARDIANS:
        if g.id == guardian_id:
            g.available = False
            return g
    return None
