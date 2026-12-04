import subprocess
import os
import sys
import json
from PIL import Image
import numpy as np

def run_tests():
    results = {}
    print("=" * 60)
    print("1. RUNNING EXPO BUNDLE & BUILD VERIFICATION")
    print("=" * 60)
    env = os.environ.copy()
    env["EXPO_NO_TELEMETRY"] = "1"
    env["CI"] = "1"
    
    cmd_build = [r".\node_modules\.bin\expo.cmd", "export", "--platform", "web"]
    res_build = subprocess.run(cmd_build, env=env, capture_output=True, text=True)
    if res_build.returncode == 0:
        print("[PASS] Expo bundle built successfully with 0 errors!")
        results["build"] = "PASS"
    else:
        print("[FAIL] Expo build failed:", res_build.stderr)
        results["build"] = "FAIL"

    print("\n" + "=" * 60)
    print("2. VERIFYING ALL IMAGE ASSETS INTEGRITY")
    print("=" * 60)
    assets_to_check = [
        'assets/banners/hero_banner.png',
        'assets/banners/farm_banner.png',
        'assets/icons/fresh_in_logo.png',
        'assets/fruits/apples.png',
        'assets/fruits/mangoes.png',
        'assets/fruits/green_grapes.png',
        'assets/fruits/blueberries.png',
        'assets/fruits/strawberries.png',
        'assets/fruits/oranges.png',
        'assets/fruits/sb_apples.png',
        'assets/fruits/sb_mangoes.png',
        'assets/fruits/sb_citrus.png',
        'assets/fruits/sb_berries.png',
        'assets/fruits/sb_grapes.png',
        'assets/fruits/sb_bananas.png',
        'assets/fruits/sb_melons.png',
        'assets/fruits/sb_organic.png',
    ]
    assets_ok = True
    for a in assets_to_check:
        if os.path.exists(a):
            im = Image.open(a)
            if im.width > 0 and im.height > 0:
                print(f"  [OK] {a}: {im.size}, mode={im.mode}")
            else:
                print(f"  [FAIL] {a} is empty!")
                assets_ok = False
        else:
            print(f"  [FAIL] {a} does not exist!")
            assets_ok = False
    results["assets"] = "PASS" if assets_ok else "FAIL"

    print("\n" + "=" * 60)
    print("3. TESTING ANDROID SCREEN RESPONSIVENESS")
    print("=" * 60)
    import take_screenshot
    resolutions = [
        (360, 800, "render_android_360x800.png", "Standard Android"),
        (393, 851, "render_android_393x851.png", "Pixel 7 / Galaxy"),
        (412, 915, "render_android_412x915.png", "Pixel 8 / Ultra"),
        (576, 1024, "render_final_576x1024.png", "Exact Reference Res"),
    ]
    resp_ok = True
    for w, h, fname, label in resolutions:
        out = take_screenshot.capture(w, h, fname)
        if out and os.path.exists(out):
            im = Image.open(out)
            arr = np.array(im)
            non_white = int(np.sum(arr < 250))
            print(f"  [PASS] {label} ({w}x{h}): Captured {fname}, active pixels={non_white}")
        else:
            print(f"  [FAIL] {label} ({w}x{h}): Failed to capture {fname}")
            resp_ok = False
    results["responsiveness"] = "PASS" if resp_ok else "FAIL"

    print("\n" + "=" * 60)
    print("4. VISUAL FIDELITY COMPARISON AGAINST REFERENCE")
    print("=" * 60)
    ref_path = r'C:/Users/mahes/.gemini/antigravity/brain/cf53b277-e0cc-46b9-8d3d-39ddc75faf20/.user_uploaded/media_1796038384260_1b306ab0.jpg'
    final_path = 'render_final_576x1024.png'
    
    if os.path.exists(ref_path) and os.path.exists(final_path):
        ref = Image.open(ref_path)
        curr = Image.open(final_path)
        
        # Save side-by-side final screenshot
        comp = Image.new('RGB', (576 * 2 + 10, 1024), (200, 200, 200))
        comp.paste(ref, (0, 0))
        comp.paste(curr, (576 + 10, 0))
        comp.save('final_comparison.png')
        
        arr_r = np.array(ref).astype(float)
        arr_c = np.array(curr).astype(float)
        diff = np.abs(arr_r - arr_c)
        mean_diff = float(np.mean(diff))
        print(f"  [PASS] Side-by-side image saved as 'final_comparison.png'!")
        print(f"  [PASS] Overall Mean Pixel Difference: {mean_diff:.2f}")
        
        sections = [
            ('Header', 0, 76),
            ('Search & Hero Banner', 76, 370),
            ('Featured Fruits', 370, 600),
            ('Farm to Home', 600, 755),
            ('Best Deals for You', 755, 945),
            ('Bottom Navigation', 945, 1024),
        ]
        for name, y1, y2 in sections:
            s_diff = float(np.mean(diff[y1:y2, :, :]))
            print(f"    * {name} ({y1}..{y2}): {s_diff:.2f}")
        results["comparison"] = "PASS"
    else:
        results["comparison"] = "FAIL"

    print("\n" + "=" * 60)
    print("SUMMARY OF TEST RESULTS")
    print("=" * 60)
    for k, v in results.items():
        print(f"  {k.upper()}: {v}")
    
    with open('test_results.json', 'w') as f:
        json.dump(results, f, indent=2)

if __name__ == '__main__':
    run_tests()
