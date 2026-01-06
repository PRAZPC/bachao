#!/usr/bin/env python3
"""
Admin Assignment Script for Bachao Backend
===========================================

This script allows you to assign admin role to users in the system.
It handles proper enum case formatting and provides user-friendly interface.

Usage:
    python assign_admin.py                    # Interactive mode
    python assign_admin.py --user-id 1       # Assign admin to user ID 1
    python assign_admin.py --phone 1234567891 # Assign admin to user by phone
    python assign_admin.py --list            # List all users
    python assign_admin.py --remove-admin 1  # Remove admin role from user ID 1
"""

import sqlite3
import argparse
import sys
from typing import Optional, List, Tuple

VALID_ROLES = ['USER', 'GUARDIAN', 'DISPATCHER', 'ADMIN']

class AdminManager:
    def __init__(self, db_path: str = 'bachao.db'):
        self.db_path = db_path
    
    def _get_connection(self) -> sqlite3.Connection:
        """Get database connection"""
        return sqlite3.connect(self.db_path)
    
    def list_users(self) -> List[Tuple]:
        """List all users in the system"""
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute('''
                SELECT id, phone_number, name, email, role, is_active, created_at 
                FROM users 
                ORDER BY id
            ''')
            return cursor.fetchall()
    
    def get_user_by_id(self, user_id: int) -> Optional[Tuple]:
        """Get user by ID"""
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute('''
                SELECT id, phone_number, name, email, role, is_active 
                FROM users 
                WHERE id = ?
            ''', (user_id,))
            return cursor.fetchone()
    
    def get_user_by_phone(self, phone_number: str) -> Optional[Tuple]:
        """Get user by phone number"""
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute('''
                SELECT id, phone_number, name, email, role, is_active 
                FROM users 
                WHERE phone_number = ?
            ''', (phone_number,))
            return cursor.fetchone()
    
    def update_user_role(self, user_id: int, new_role: str) -> bool:
        """Update user role"""
        if new_role not in VALID_ROLES:
            print(f"Invalid role: {new_role}. Valid roles: {', '.join(VALID_ROLES)}")
            return False
        
        with self._get_connection() as conn:
            cursor = conn.cursor()
            
            # Check if user exists
            user = self.get_user_by_id(user_id)
            if not user:
                print(f"User with ID {user_id} not found!")
                return False
            
            # Update role
            cursor.execute('UPDATE users SET role = ? WHERE id = ?', (new_role, user_id))
            conn.commit()
            
            if cursor.rowcount > 0:
                print(f"✅ Successfully updated user {user[2]} (ID: {user_id}) role to {new_role}")
                return True
            else:
                print(f"❌ Failed to update user role")
                return False
    
    def assign_admin(self, user_id: int) -> bool:
        """Assign admin role to user"""
        return self.update_user_role(user_id, 'ADMIN')
    
    def remove_admin(self, user_id: int) -> bool:
        """Remove admin role (set to USER)"""
        return self.update_user_role(user_id, 'USER')
    
    def print_users_table(self):
        """Print formatted users table"""
        users = self.list_users()
        
        if not users:
            print("No users found in the database.")
            return
        
        print("\n" + "="*80)
        print(f"{'ID':<3} {'Phone':<15} {'Name':<20} {'Email':<25} {'Role':<10} {'Active':<6}")
        print("="*80)
        
        for user in users:
            user_id, phone, name, email, role, is_active, created_at = user
            active_status = "Yes" if is_active else "No"
            print(f"{user_id:<3} {phone:<15} {name:<20} {email:<25} {role:<10} {active_status:<6}")
        
        print("="*80)
        print(f"Total users: {len(users)}")

def main():
    parser = argparse.ArgumentParser(
        description="Assign admin role to users in Bachao system",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python assign_admin.py --list                    # List all users
  python assign_admin.py --user-id 1               # Make user ID 1 an admin
  python assign_admin.py --phone 1234567891        # Make user with phone number admin
  python assign_admin.py --remove-admin 1          # Remove admin from user ID 1
  python assign_admin.py --role DISPATCHER --user-id 1  # Set custom role
        """
    )
    
    parser.add_argument('--list', action='store_true', help='List all users')
    parser.add_argument('--user-id', type=int, help='User ID to assign admin role')
    parser.add_argument('--phone', type=str, help='Phone number to assign admin role')
    parser.add_argument('--remove-admin', type=int, help='Remove admin role from user ID')
    parser.add_argument('--role', type=str, choices=VALID_ROLES, help='Custom role to assign')
    
    args = parser.parse_args()
    
    admin_manager = AdminManager()
    
    # List users
    if args.list:
        admin_manager.print_users_table()
        return
    
    # Remove admin
    if args.remove_admin is not None:
        admin_manager.remove_admin(args.remove_admin)
        return
    
    # Assign role by user ID
    if args.user_id is not None:
        role = args.role or 'ADMIN'
        admin_manager.update_user_role(args.user_id, role)
        return
    
    # Assign role by phone number
    if args.phone is not None:
        user = admin_manager.get_user_by_phone(args.phone)
        if user:
            role = args.role or 'ADMIN'
            admin_manager.update_user_role(user[0], role)
        else:
            print(f"User with phone number {args.phone} not found!")
        return
    
    # Interactive mode if no arguments provided
    if len(sys.argv) == 1:
        print("Admin Assignment Tool - Interactive Mode")
        print("="*50)
        
        admin_manager.print_users_table()
        
        try:
            user_input = input("\nEnter user ID to make admin (or 'q' to quit): ").strip()
            if user_input.lower() == 'q':
                print("Goodbye!")
                return
            
            user_id = int(user_input)
            admin_manager.assign_admin(user_id)
            
            print("\n Remember to:")
            print("1. Have the user login again to get a new JWT token")
            print("2. Use the new token for admin access")
            
        except ValueError:
            print("Please enter a valid user ID")
        except KeyboardInterrupt:
            print("\nGoodbye!")
    else:
        parser.print_help()

if __name__ == "__main__":
    main()