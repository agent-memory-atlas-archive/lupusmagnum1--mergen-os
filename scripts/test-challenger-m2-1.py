#!/usr/bin/env python3
"""
Mergen OS - Challenger M2-1 Adversarial Stress Test Suite
Tests sidecars/ui_act.py click_sequence and edge cases under adversarial conditions.
"""
import sys
import os
import json
import time
import subprocess
import threading
import ctypes

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PYTHON_EXE = sys.executable
UI_ACT_PY = os.path.join(REPO, 'sidecars', 'ui_act.py')

u32 = ctypes.windll.user32

results = {
    'summary': {
        'total': 0,
        'passed': 0,
        'failed': 0
    },
    'tests': []
}

def record_test(name, passed, details):
    results['summary']['total'] += 1
    if passed:
        results['summary']['passed'] += 1
    else:
        results['summary']['failed'] += 1
    results['tests'].append({
        'name': name,
        'passed': passed,
        'details': details
    })
    status = "PASS" if passed else "FAIL"
    print(f"[{status}] {name}: {details}", flush=True)

def run_ui_act(payload_str, timeout=35):
    cmd = [PYTHON_EXE, UI_ACT_PY]
    if payload_str is not None:
        cmd.append(payload_str)
    t0 = time.time()
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    dur = time.time() - t0
    stdout = p.stdout.strip()
    stderr = p.stderr.strip()
    parsed = None
    try:
        parsed = json.loads(stdout)
    except Exception as e:
        parsed = None
    return {
        'returncode': p.returncode,
        'stdout': stdout,
        'stderr': stderr,
        'parsed': parsed,
        'duration': dur
    }

def test_cli_boundaries():
    print("\n--- 1. CLI & Input Parsing Boundary Tests ---", flush=True)
    
    # 1. No arguments
    r = run_ui_act(None)
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('error') == 'WINDOW_NOT_FOUND')
    record_test("No CLI arguments", ok, f"returncode={r['returncode']}, parsed={r['parsed']}")

    # 2. Malformed JSON
    r = run_ui_act("{invalid json")
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and 'JSONDecodeError' in str(r['parsed'].get('error')))
    record_test("Malformed JSON CLI argument", ok, f"returncode={r['returncode']}, error={r['parsed'].get('error') if r['parsed'] else None}")

    # 3. Unknown action on non-window
    r = run_ui_act(json.dumps({'action': 'nonexistent_action', 'hwnd': 12345}))
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False)
    record_test("Unknown action invalid hwnd", ok, f"returncode={r['returncode']}, parsed={r['parsed']}")

    # 4. Non-existent window hwnd (99999999)
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': 99999999, 'targets': ['Bir', 'İki']}))
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('error') == 'WINDOW_NOT_FOUND')
    record_test("Non-existent HWND (99999999)", ok, f"returncode={r['returncode']}, error={r['parsed'].get('error') if r['parsed'] else None}")

    # 5. Invalid HWND values (0, -1, string, None)
    for invalid_h in [0, -1, "abc", None]:
        r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': invalid_h, 'targets': ['Bir']}))
        ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('error') == 'WINDOW_NOT_FOUND')
        record_test(f"Invalid HWND ({invalid_h})", ok, f"error={r['parsed'].get('error') if r['parsed'] else None}")

def test_live_window_and_targets():
    print("\n--- 2. Live Window & Targets Boundary Tests (Tkinter GUI Window) ---", flush=True)
    import tkinter as tk
    
    app_state = {
        'hwnd': 0,
        'clicks': {
            'Bir': 0,
            'İki': 0,
            'DisabledBtn': 0
        },
        'ready': False,
        'stop': False
    }

    def run_gui():
        root = tk.Tk()
        root.title("MergenChallengerTestWindow")
        root.geometry("300x200+100+100")
        
        def on_bir():
            app_state['clicks']['Bir'] += 1
        def on_iki():
            app_state['clicks']['İki'] += 1
        def on_disabled():
            app_state['clicks']['DisabledBtn'] += 1

        b1 = tk.Button(root, text="Bir", command=on_bir)
        b1.pack(pady=5)
        b2 = tk.Button(root, text="İki", command=on_iki)
        b2.pack(pady=5)
        bd = tk.Button(root, text="DisabledBtn", state="disabled", command=on_disabled)
        bd.pack(pady=5)

        root.update()
        hwnd = u32.FindWindowW(None, "MergenChallengerTestWindow")
        app_state['hwnd'] = hwnd
        app_state['ready'] = True

        while not app_state['stop']:
            root.update()
            time.sleep(0.02)
        try:
            root.destroy()
        except Exception:
            pass

    th = threading.Thread(target=run_gui, daemon=True)
    th.start()

    # Wait for GUI window to appear
    for _ in range(50):
        if app_state['ready'] and app_state['hwnd'] > 0:
            break
        time.sleep(0.1)

    hwnd = app_state['hwnd']
    print(f"Tkinter GUI Window HWND: {hwnd}", flush=True)
    if not hwnd or not u32.IsWindow(hwnd):
        record_test("Tkinter window setup", False, f"Could not create test window: hwnd={hwnd}")
        app_state['stop'] = True
        return

    record_test("Tkinter test window created", True, f"hwnd={hwnd}")

    # Case 2.1: Empty targets []
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': []}))
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('error') == 'NO_TARGETS' and r['parsed'].get('clicked') == 0)
    record_test("Empty targets []", ok, f"parsed={r['parsed']}")

    # Case 2.2: Missing targets key
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd}))
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('error') == 'NO_TARGETS')
    record_test("Missing targets key", ok, f"parsed={r['parsed']}")

    # Case 2.3: Non-list targets (string, int, dict)
    for bad_targets in ["Bir", 12345, {"target": "Bir"}]:
        r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': bad_targets}))
        ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('error') == 'NO_TARGETS')
        record_test(f"Non-list targets ({type(bad_targets).__name__})", ok, f"error={r['parsed'].get('error') if r['parsed'] else None}")

    # Case 2.4: Targets element {'name': None} - exception handling in collect/name parsing
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': [{'name': None}]}))
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False)
    record_test("Targets element {'name': None}", ok, f"returncode={r['returncode']}, error={r['parsed'].get('error') if r['parsed'] else None}")

    # Case 2.5: Single element target ['Bir']
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': ['Bir']}))
    time.sleep(0.1)
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is True and r['parsed'].get('clicked') == 1 and app_state['clicks']['Bir'] == 1)
    record_test("Single element target ['Bir']", ok, f"parsed={r['parsed']}, click_count={app_state['clicks']['Bir']}")

    # Case 2.6: Repeated buttons in a sequence (['Bir', 'Bir', 'Bir'])
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': ['Bir', 'Bir', 'Bir']}))
    time.sleep(0.1)
    # Total Bir clicks should now be 1 + 3 = 4
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is True and r['parsed'].get('clicked') == 3 and app_state['clicks']['Bir'] == 4)
    record_test("Repeated button sequence ['Bir', 'Bir', 'Bir']", ok, f"parsed={r['parsed']}, total_clicks={app_state['clicks']['Bir']}")

    # Case 2.7: Non-existent element in targets ['VarOlmayanDugme']
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': ['VarOlmayanDugme']}))
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('clicked') == 0 and any('NOT_FOUND' in e for e in r['parsed'].get('errors', [])))
    record_test("Non-existent element ['VarOlmayanDugme']", ok, f"parsed={r['parsed']}")

    # Case 2.8: Duplicate non-existent elements: ['Olmayan', 'Olmayan']
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': ['Olmayan', 'Olmayan']}))
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('clicked') == 0 and len(r['parsed'].get('errors', [])) == 2)
    record_test("Duplicate non-existent elements", ok, f"errors={r['parsed'].get('errors') if r['parsed'] else None}")

    # Case 2.9: Mixed sequence (partial success): ['Bir', 'Olmayan', 'İki']
    prev_bir = app_state['clicks']['Bir']
    prev_iki = app_state['clicks']['İki']
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': ['Bir', 'Olmayan', 'İki']}))
    time.sleep(0.1)
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('clicked') == 2 and any('NOT_FOUND: Olmayan' in e for e in r['parsed'].get('errors', [])))
    record_test("Mixed sequence (partial success)", ok, f"clicked={r['parsed'].get('clicked') if r['parsed'] else None}, errors={r['parsed'].get('errors') if r['parsed'] else None}")

    # Case 2.10: Disabled element: ['DisabledBtn']
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': ['DisabledBtn']}))
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is False and r['parsed'].get('clicked') == 0 and any('DISABLED' in e for e in r['parsed'].get('errors', [])) and app_state['clicks']['DisabledBtn'] == 0)
    record_test("Disabled button ['DisabledBtn']", ok, f"parsed={r['parsed']}, disabled_clicks={app_state['clicks']['DisabledBtn']}")

    # Case 2.11: Performance test - 10-key sequence timing
    seq10 = ['Bir', 'İki', 'Bir', 'İki', 'Bir', 'İki', 'Bir', 'İki', 'Bir', 'İki']
    t0 = time.time()
    r = run_ui_act(json.dumps({'action': 'click_sequence', 'hwnd': hwnd, 'targets': seq10}))
    elapsed = time.time() - t0
    ok = (r['returncode'] == 0 and r['parsed'] is not None and r['parsed'].get('ok') is True and r['parsed'].get('clicked') == 10 and elapsed < 3.0)
    record_test("10-key sequence performance (<3.0s)", ok, f"clicked={r['parsed'].get('clicked') if r['parsed'] else None}, duration={elapsed:.3f}s")

    app_state['stop'] = True

if __name__ == '__main__':
    test_cli_boundaries()
    test_live_window_and_targets()
    
    print("\n================ TEST SUMMARY ================", flush=True)
    print(f"Total Tests: {results['summary']['total']}", flush=True)
    print(f"Passed:      {results['summary']['passed']}", flush=True)
    print(f"Failed:      {results['summary']['failed']}", flush=True)
    print("==============================================", flush=True)
    
    out_file = os.path.join(REPO, 'challenger_m2_1_results.json')
    with open(out_file, 'w', encoding='utf-8') as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    print(f"Results saved to: {out_file}", flush=True)

    if results['summary']['failed'] > 0:
        sys.exit(1)
    sys.exit(0)
