// 玩家標籤用的 Firebase 專案。兩個都填了，「評論」分頁才會出現玩家標籤；留空就不顯示。
// 這兩個值本來就是公開的（每個打開網頁的人都看得到），真正的保護在 firebase/firestore.rules。
globalThis.SSSHOP_CONFIG = { apiKey: '', projectId: '' };
