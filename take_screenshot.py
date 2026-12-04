import subprocess
import os
import sys
import shutil
import glob
import numpy as np
from PIL import Image

def prepare_local_dist():
    if os.path.exists('dist_local'):
        shutil.rmtree('dist_local')
    shutil.copytree('dist', 'dist_local')

    with open('dist_local/index.html', 'r', encoding='utf-8') as f:
        content = f.read()

    content = content.replace('src="/_expo/', 'src="./_expo/')
    content = content.replace('href="/_expo/', 'href="./_expo/')

    with open('dist_local/index.html', 'w', encoding='utf-8') as f:
        f.write(content)

    for js_file in glob.glob('dist_local/_expo/static/js/web/*.js'):
        with open(js_file, 'r', encoding='utf-8') as f:
            js = f.read()
        js = js.replace('"/assets/', '"./assets/')
        with open(js_file, 'w', encoding='utf-8') as f:
            f.write(js)

def capture(width=430, height=932, out_name='render_current.png'):
    prepare_local_dist()

    chrome = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
    html_path = os.path.abspath('dist_local/index.html')
    out_png = os.path.abspath(out_name)

    if os.path.exists(out_png):
        try:
            os.remove(out_png)
        except:
            pass

    cmd = [
        chrome,
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--allow-file-access-from-files',
        f'--window-size={width},{height}',
        '--virtual-time-budget=5000',
        f'--screenshot={out_png}',
        f'file:///{html_path}'
    ]
    subprocess.run(cmd, capture_output=True, text=True)
    if os.path.exists('dist_local'):
        shutil.rmtree('dist_local', ignore_errors=True)

    if os.path.exists(out_png):
        im = Image.open(out_png)
        arr = np.array(im)
        non_white = int(np.sum(arr < 250))
        print(f"Captured {out_name}: size={im.size}, non_white_pixels={non_white}")
        return out_png
    else:
        print("Failed to capture screenshot")
        return None

if __name__ == '__main__':
    w = int(sys.argv[1]) if len(sys.argv) > 1 else 576
    h = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
    out = sys.argv[3] if len(sys.argv) > 3 else 'render_verified_full.png'
    capture(w, h, out)
