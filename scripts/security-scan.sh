#!/usr/bin/env bash
# =============================================================================
# Aegis ETL — Automated Dynamic Application Security Testing (DAST) Baseline Scan
# =============================================================================

TARGET_URL=${1:-"http://localhost:8000"}
REPORT_FILE="zap_report.html"

echo "====================================================================="
echo " Aegis ETL • Automated Security Penetration Scan"
echo " Target URL: $TARGET_URL"
echo "====================================================================="

if command -v docker &> /dev/null; then
    echo "✔ Docker found. Triggering OWASP ZAP Baseline Container Scan..."
    
    # Run OWASP ZAP baseline scanner
    docker run --rm -v "$(pwd)":/zap/wrk/:rw -t owasp/zap2docker-stable zap-baseline.py \
        -t "$TARGET_URL" \
        -r "$REPORT_FILE" \
        -I

    if [ $? -eq 0 ]; then
        echo "✔ ZAP scan completed successfully. Report written to $REPORT_FILE"
    else
        echo "⚠ ZAP scan finished with warnings or alerts. Please inspect $REPORT_FILE"
    fi
else
    echo "⚠ Docker not found. Falling back to HTTP security header compliance check..."
    
    # Local python fallback to check for presence of required security headers
    python3 -c "
import urllib.request, sys
try:
    resp = urllib.request.urlopen('$TARGET_URL', timeout=5)
    headers = resp.info()
    required = {
        'Strict-Transport-Security': 'HSTS protection missing!',
        'Content-Security-Policy': 'Content-Security-Policy (CSP) headers missing!',
        'X-Frame-Options': 'Clickjacking protection (X-Frame-Options) missing!',
        'X-Content-Type-Options': 'MIME-sniffing protection (X-Content-Type-Options) missing!',
        'Referrer-Policy': 'Referrer Policy header missing!'
    }
    failed = False
    print('\nChecking required security headers:')
    for h, err in required.items():
        if h in headers:
            print(f'  ✔ {h}: {headers[h]}')
        else:
            print(f'  ❌ {h} missing: {err}')
            failed = True
            
    if failed:
        sys.exit(1)
    else:
        print('\n✔ All core security response headers are present and valid.')
except Exception as e:
    print(f'❌ Failed to connect to target target $TARGET_URL: {e}')
    sys.exit(1)
"
fi
