// 広告（AdMob）の設定。Android アプリの中だけで使う（Web 版では広告を出さない）。
// ★ IDを変えるときは、このファイルだけを書きかえる（手順：docs/android-native.md の 3-1）。
// どちらのIDを使うかは、ビルドの種類で決まる：
//   ・デバッグ版（実機確認用の debug.apk）……… TEST_ADS（Google のテスト用ID。自分の本番広告を押してしまう事故を防ぐ）
//   ・リリース版（Play に出す AAB・APK）……… PRODUCTION_ADS（オーナーの AdMob の本番ID）
// しくみ：android/app/src/debug|release/assets/public/ads-build.json（{"mode":"test"|"production"}）がビルドの種類ごとにアプリに入り、
//   src/native.js がそれを読んでIDを選ぶ（読めなければ安全のためテスト用）。アプリIDは android/app/build.gradle が
//   このファイルから読んで、ビルドの種類ごとに AndroidManifest に入れる（ビルドのログ・tools/test.mjs で確かめられる）。
export const TEST_ADS = {
  appId: 'ca-app-pub-3940256099942544~3347511713',      // Google のテスト用アプリID（Android）
  banner: 'ca-app-pub-3940256099942544/9214589741',     // テスト用 アダプティブ バナー
  rewarded: 'ca-app-pub-3940256099942544/5224354917',   // テスト用 リワード
  publisherId: 'pub-3940256099942544',
};
export const PRODUCTION_ADS = {
  appId: 'ca-app-pub-3267026111299066~6770349403',      // AdMob のアプリID（当たれ！ロト神社・Android）。「~」を含む
  banner: 'ca-app-pub-3267026111299066/6578777719',     // バナー「ロト神社_バナー_タブの上」
  rewarded: 'ca-app-pub-3267026111299066/9013369368',   // リワード「ロト神社_リワード_神託3回」（報酬 3・アイテム「神託」）
  publisherId: 'pub-3267026111299066',                  // パブリッシャーID（app-ads.txt に書いたもの）
};
// ビルドの種類（ads-build.json の mode）→ 使うID。'production' のときだけ本番
export const adsFor = mode => (mode === 'production' ? PRODUCTION_ADS : TEST_ADS);
export const isTestAds = ads => ads.appId === TEST_ADS.appId;
