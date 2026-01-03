#!/usr/bin/env python3
"""
Backend server runner for Bachau Emergency System
Run this from the backend directory to start the FastAPI server
"""

import sys
import os
import uvicorn

# Add the backend directory to Python path so imports work correctly
backend_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, backend_dir)

# Add packages directory for sms_core
packages_dir = os.path.join(backend_dir, '..', 'packages')
packages_dir = os.path.abspath(packages_dir)
sys.path.insert(0, packages_dir)
print(f"Added packages directory to path: {packages_dir}")

if __name__ == "__main__":
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0", 
        port=8000,
        reload=True,
        reload_dirs=[backend_dir]
    )