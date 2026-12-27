// 玩家標籤用的 Firebase 專案。兩個都填了，「評論」分頁才會出現玩家標籤；留空就不顯示。
// 這兩個值本來就是公開的（每個打開網頁的人都看得到），真正的保護在 firebase/firestore.rules。
globalThis.SSSHOP_CONFIG = {
  apiKey: 'AIzaSyABhHFcaRvhlxSU5gTQgb5A9kKzJG2juw4', projectId: 'ssshop-99e0d',
  // 特價通知用的公開鑰匙，跟 SSShop PC 的 site/config.js 一樣：sign 認寄件人、box 加密登記資料。
  // 對應的私鑰在 steam-sale 專案的 GitHub Secrets（NOTIFY_KEY），通知也是從那個專案發的
  push: {
    sign: 'BGBdNRA2FzBnsRS-0L0maegasbL41SidAfAsSHU9_CzfBrun0ychjcd3xGYS3lwPJJlnzpPxAtxnUvXRPxtCo8E',
    box: 'BIy5VY6FNAqOVIJ4TWlHFfX_OIVdeg0acSc4ojmuJgTuX6oPaHLqlCdT3MLDddQM95nO79gNbMxuIYeoXWsshOQ',
  },
};
