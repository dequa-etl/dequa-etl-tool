import os
import re

components_dir = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components"

files = [f for f in os.listdir(components_dir) if f.endswith(".tsx")]

no_icon_cards = []
has_icon_cards = []

for fname in files:
    fpath = os.path.join(components_dir, fname)
    with open(fpath, "r", encoding="utf-8") as f:
        content = f.read()

    # Find <StandardMetricsCard ... /> blocks
    # Use balanced braces / pattern to extract props
    lines = content.splitlines()
    in_card = False
    card_buf = []
    card_start_line = 0

    for i, line in enumerate(lines):
        if "<StandardMetricsCard" in line:
            in_card = True
            card_buf = [line]
            card_start_line = i + 1
            if "/>" in line or (">" in line and not line.strip().endswith("<StandardMetricsCard")):
                # single line
                in_card = False
                block = " ".join(card_buf)
                label_m = re.search(r'label=[\'"]([^\'"]+)[\'"]', block)
                lbl = label_m.group(1) if label_m else "UNKNOWN"
                if "icon=" in block:
                    has_icon_cards.append((fname, card_start_line, lbl))
                else:
                    no_icon_cards.append((fname, card_start_line, lbl))
        elif in_card:
            card_buf.append(line)
            if "/>" in line or ">" in line:
                in_card = False
                block = " ".join(card_buf)
                label_m = re.search(r'label=[\'"]([^\'"]+)[\'"]', block)
                lbl = label_m.group(1) if label_m else "UNKNOWN"
                if "icon=" in block:
                    has_icon_cards.append((fname, card_start_line, lbl))
                else:
                    no_icon_cards.append((fname, card_start_line, lbl))

print(f"Cards with icon: {len(has_icon_cards)}")
print(f"Cards WITHOUT icon: {len(no_icon_cards)}")
print("\nFiles with cards missing icon:")
by_file = {}
for f, l, lbl in no_icon_cards:
    by_file.setdefault(f, []).append((l, lbl))

for f, items in sorted(by_file.items()):
    print(f"  {f} ({len(items)} cards missing icon):")
    for l, lbl in items:
        print(f"    Line {l}: {lbl}")
