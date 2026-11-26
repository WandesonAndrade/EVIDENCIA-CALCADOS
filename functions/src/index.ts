import { onRequest } from "firebase-functions/v2/https";

let appInstance: any = null;
function getApp() {
  if (!appInstance) {
    const appModule = require("../server.cjs");
    appInstance = appModule.default || appModule.app || appModule;
  }
  return appInstance;
}

let adminDbInstance: any = null;
function getAdminDb() {
  if (!adminDbInstance) {
    const { initializeApp, getApps } = require("firebase-admin/app");
    const { getFirestore } = require("firebase-admin/firestore");
    const adminApp = getApps().length ? getApps()[0] : initializeApp();
    const dbId = process.env.VITE_FIRESTORE_DATABASE_ID || "ai-studio-09694ade-3353-47cf-8db0-531b70401d1b";
    adminDbInstance = getFirestore(adminApp, dbId);
  }
  return adminDbInstance;
}

// Expondo a API completa publicamente com permissão allUsers
export const api = onRequest(
  {
    region: "us-central1",
    memory: "512MiB",
    timeoutSeconds: 300,
    minInstances: 0,
    cors: true,
    invoker: "public",
  },
  async (req: any, res: any) => {
    // Endpoint seguro via Admin SDK para resolver CPF -> E-mail sem expor /users nas Firestore Rules
    if (req.method === "POST" && (req.path === "/api/auth/resolve-cpf" || req.url === "/api/auth/resolve-cpf")) {
      res.setHeader("Content-Type", "application/json");
      try {
        const rawCpf = req.body?.cpf;
        const cleanCpf = typeof rawCpf === "string" ? rawCpf.replace(/\D/g, "").slice(0, 11) : "";
        if (!cleanCpf || cleanCpf.length !== 11) {
          return res.status(400).json({ success: false, message: "CPF inválido." });
        }

        const snap = await getAdminDb()
          .collection("users")
          .where("cpf", "==", cleanCpf)
          .limit(1)
          .get();

        if (snap.empty) {
          return res.json({ success: true, found: false });
        }

        const userData = snap.docs[0].data() || {};
        const realEmail = userData.emailReal || userData.email || "";
        return res.json({
          success: true,
          found: true,
          email: String(realEmail).trim().toLowerCase(),
          name: userData.name || "",
        });
      } catch (err: any) {
        console.error("[Admin Auth resolve-cpf Error]", err);
        return res.status(500).json({ success: false, message: err?.message || "Erro interno" });
      }
    }

    // Endpoint autenticado via Admin SDK para localizar vínculo por e-mail (Google Sign-In / equipe)
    if (req.method === "POST" && (req.path === "/api/auth/resolve-email" || req.url === "/api/auth/resolve-email")) {
      res.setHeader("Content-Type", "application/json");
      try {
        const authHeader = req.headers?.authorization || "";
        const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
        if (!idToken) {
          return res.status(401).json({ success: false, message: "Token ausente." });
        }

        const { getAuth } = require("firebase-admin/auth");
        const { initializeApp, getApps } = require("firebase-admin/app");
        const adminApp = getApps().length ? getApps()[0] : initializeApp();
        const decoded = await getAuth(adminApp).verifyIdToken(idToken);
        const tokenEmail = (decoded.email || "").toLowerCase().trim();
        if (!tokenEmail) {
          return res.json({ success: true, found: false });
        }

        const adminDb = getAdminDb();
        const usersCol = adminDb.collection("users");

        for (const field of ["emailReal", "googleEmail", "email"]) {
          const snap = await usersCol.where(field, "==", tokenEmail).limit(1).get();
          if (!snap.empty) {
            return res.json({
              success: true,
              found: true,
              docId: snap.docs[0].id,
              profile: snap.docs[0].data(),
            });
          }
        }

        return res.json({ success: true, found: false });
      } catch (err: any) {
        console.error("[Admin Auth resolve-email Error]", err);
        return res.status(500).json({ success: false, message: err?.message || "Erro interno" });
      }
    }

    return getApp()(req, res);
  }
);
