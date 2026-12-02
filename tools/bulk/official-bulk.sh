#!/usr/bin/env bash
# エミュレーターでデバッグ版のアプリを起動し、アプリ自身の通信で公式の回別CSVを読む（official-bulk.yml から呼ぶ）
# 使い方：bash tools/bulk/official-bulk.sh <デバッグAPK> <plan.json> <結果ファイル> <制限時間（分）>
set -uo pipefail
APK=$(ls $1 | head -1)
PKG=io.github.fullmoonsatoshisudo.lotojinja
adb wait-for-device
for i in $(seq 1 30); do [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ] && break; sleep 2; done
sleep 30
timeout 300 adb install -r "$APK"
adb shell am start -n "$PKG/.MainActivity"
sleep 10
node tools/bulk/fetch-in-app.mjs "$2" "$3" "$PKG" "$4"
echo "結果：$(wc -l < "$3") 件"
exit 0
