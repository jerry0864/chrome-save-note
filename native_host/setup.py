import json
import sys
import os
import winreg

def main():
    ext_id = sys.argv[1] if len(sys.argv) > 1 else ""
    if not ext_id:
        print("[ERROR] No extension ID provided")
        sys.exit(1)

    base_dir = os.path.dirname(os.path.abspath(__file__))
    manifest_path = os.path.join(base_dir, 'host_manifest.json')
    bat_path = os.path.join(base_dir, 'host.bat')

    with open(manifest_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    data['path'] = bat_path
    data['allowed_origins'] = [f'chrome-extension://{ext_id}/']

    with open(manifest_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

    print("[OK] host_manifest.json updated")

    reg_key = r'Software\Google\Chrome\NativeMessagingHosts\com.savenote.host'
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, reg_key) as key:
        winreg.SetValueEx(key, '', 0, winreg.REG_SZ, manifest_path)

    print("[OK] Registry written")
    print()
    print("================================================")
    print(" Installation complete!")
    print("================================================")
    print(" Last step: go to chrome://extensions/")
    print(" and click Refresh on the Save Note extension.")
    print()
    print(" Usage: select text on any webpage, type a")
    print(" comment, click Save.")
    print(" Notes save directory will be chosen on first save.")
    print("================================================")

if __name__ == '__main__':
    main()
