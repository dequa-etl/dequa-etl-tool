import os
import re

components_dir = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components"

files = [f for f in os.listdir(components_dir) if f.endswith(".tsx")]

print("Scanning all components for StandardMetricsCard and icon usages...")
card_usages = []
variants = set()

for fname in files:
    fpath = os.path.join(components_dir, fname)
    with open(fpath, "r", encoding="utf-8") as f:
        content = f.read()

    # Find all <StandardMetricsCard ... /> blocks
    matches = re.finditer(r'<StandardMetricsCard\b([^>]*)/?>', content, re.DOTALL)
    for m in matches:
        block = m.group(1)
        # extract label
        label_m = re.search(r'label=[\'"]([^\'"]+)[\'"]', block)
        icon_m = re.search(r'icon=\{([^\}]+)\}', block)
        variant_m = re.search(r'variant=[\'"]([^\'"]+)[\'"]', block)
        
        lbl = label_m.group(1) if label_m else "UNKNOWN"
        ic = icon_m.group(1) if icon_m else "NO_ICON"
        vr = variant_m.group(1) if variant_m else "DEFAULT"
        variants.add(vr)
        card_usages.append((fname, lbl, ic, vr))

print(f"Total StandardMetricsCard instances found: {len(card_usages)}")
print("Variants encountered:", sorted(variants))
print("\nSample instances:")
for u in card_usages[:15]:
    print(f"  [{u[0]}] {u[1]} -> icon={u[2]}, variant={u[3]}")
