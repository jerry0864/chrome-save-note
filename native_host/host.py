#!/usr/bin/env python3
import sys
import json
import struct
import os
from datetime import datetime

CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'config.json')


def get_save_dir():
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
                d = json.load(f).get('save_dir', '')
                if d and os.path.isdir(d):
                    return d
        except Exception:
            pass

    import tkinter as tk
    from tkinter import filedialog
    root = tk.Tk()
    root.withdraw()
    root.attributes('-topmost', True)
    folder = filedialog.askdirectory(title='选择笔记保存目录')
    root.destroy()

    if not folder:
        return None  # 用户未选择，静默处理

    with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
        json.dump({'save_dir': folder}, f, ensure_ascii=False, indent=2)

    return folder


def read_message():
    raw = sys.stdin.buffer.read(4)
    if len(raw) < 4:
        return None
    length = struct.unpack('@I', raw)[0]
    return json.loads(sys.stdin.buffer.read(length).decode('utf-8'))


def send_message(obj):
    msg = json.dumps(obj, ensure_ascii=False).encode('utf-8')
    sys.stdout.buffer.write(struct.pack('@I', len(msg)))
    sys.stdout.buffer.write(msg)
    sys.stdout.buffer.flush()


def format_note(data):
    time_str = data.get('time', '')
    try:
        t = datetime.strptime(time_str, '%Y-%m-%d %H:%M:%S')
        hhmm = t.strftime('%H:%M')
    except Exception:
        hhmm = time_str[11:16] if len(time_str) >= 16 else time_str

    url = data.get('url', '').strip()
    title = data.get('title', '').strip()
    selected_text = data.get('selectedText', '').strip()
    comment = data.get('comment', '').strip()

    short_title = title[:20] + '…' if len(title) > 20 else title
    is_web = url.startswith(('http://', 'https://'))

    # 用户所选标签，逐个独立追加在默认标签后面（空格分隔）
    tags = data.get('tags', [])
    if isinstance(tags, list):
        tag_suffix = ''.join(f' {t.strip()}' for t in tags if isinstance(t, str) and t.strip())
    else:
        tag_suffix = ''

    # 多行选中内容每行都加 tab 缩进
    indented = '\n\t'.join(selected_text.splitlines())

    lines = [f'- {hhmm} ', f'\t{indented}', '\t', '\t---']
    if comment:
        lines.append(f'\t{comment}')
    if short_title:
        lines.append(f'\t《{short_title}》')
    if is_web:
        lines.append(f'\t{url} #摘录/网页{tag_suffix}')
    else:
        lines.append(f'\t#摘录/网页{tag_suffix}')

    return '\n'.join(lines) + '\n'


def save_note(data):
    save_dir = get_save_dir()
    if save_dir is None:
        return False  # 用户未选择目录
    os.makedirs(save_dir, exist_ok=True)
    today = datetime.now().strftime('%Y-%m-%d')
    filepath = os.path.join(save_dir, f'{today}.md')

    block = format_note(data)
    file_has_content = os.path.exists(filepath) and os.path.getsize(filepath) > 0

    with open(filepath, 'a', encoding='utf-8') as f:
        if file_has_content:
            f.write('\n')
        f.write(block)


def main():
    while True:
        msg = read_message()
        if msg is None:
            break
        try:
            result = save_note(msg)
            if result is False:
                send_message({'success': False, 'cancelled': True})
            else:
                send_message({'success': True})
        except Exception as e:
            send_message({'success': False, 'error': str(e)})


if __name__ == '__main__':
    main()
