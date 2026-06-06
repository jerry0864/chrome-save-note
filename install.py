import json
import os
import sys
import subprocess

def find_extension_id():
    prefs_path = os.path.join(
        os.environ['LOCALAPPDATA'],
        'Google', 'Chrome', 'User Data', 'Default', 'Preferences'
    )
    if not os.path.exists(prefs_path):
        print("[ERROR] Chrome Preferences not found. Is Chrome installed?")
        return None

    with open(prefs_path, 'r', encoding='utf-8') as f:
        prefs = json.load(f)

    extensions = prefs.get('extensions', {}).get('settings', {})
    base_dir = os.path.dirname(os.path.abspath(__file__))
    extension_dir = os.path.normpath(os.path.join(base_dir, 'extension'))

    for ext_id, ext_data in extensions.items():
        path = os.path.normpath(ext_data.get('path', ''))
        if path == extension_dir:
            return ext_id

    return None

def main():
    print("================================================")
    print(" Chrome Save Note - Installer")
    print("================================================")

    ext_id = find_extension_id()
    if not ext_id:
        print()
        print("[ERROR] Extension not found in Chrome.")
        print()
        print(" Please load the extension first:")
        print(" 1. Open Chrome and go to chrome://extensions/")
        print(" 2. Enable Developer mode (top right)")
        print(" 3. Click 'Load unpacked'")
        print(" 4. Select the 'extension' folder inside this directory")
        print(" 5. Run install.bat again")
        input("\nPress Enter to exit...")
        sys.exit(1)

    print(f"[OK] Extension found: {ext_id}")

    setup_py = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'native_host', 'setup.py')
    result = subprocess.run([sys.executable, setup_py, ext_id], capture_output=False)
    sys.exit(result.returncode)

if __name__ == '__main__':
    main()
