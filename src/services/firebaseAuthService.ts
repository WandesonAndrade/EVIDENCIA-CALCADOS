import { auth, db } from "../lib/firebase";
import {
  signInWithPopup,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updatePassword,
  deleteUser,
  User,
} from "firebase/auth";
import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
} from "firebase/firestore";
import { UserProfile, UserRole } from "../types";
import { cleanUndefinedProperties } from "../utils/cleanObject";
import { moblinkClientesService } from "./moblinkClientesService";

export const firebaseAuthService = {
  /**
   * Escuta alterações de estado de autenticação no Firebase Auth
   */
  subscribeAuthState(callback: (user: User | null) => void) {
    return onAuthStateChanged(auth, callback);
  },

  /**
   * Verifica e sincroniza existência no Firestore no login (Google ou E-mail):
   * Procura por UID ou por E-mail vinculado / Whitelist de colaboradores.
   */
  async fetchOrSyncUserProfile(user: User): Promise<UserProfile> {
    const uid = user.uid;
    const email = (user.email || "").toLowerCase().trim();
    const name = user.displayName || "Cliente Evidência";
    const photoURL = user.photoURL || "";

    const userRef = doc(db, "users", uid);
    let existingProfile: UserProfile | null = null;
    let preAuthDocId: string | null = null;

    try {
      // 1. Tenta buscar diretamente pelo UID no Firestore
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        existingProfile = snap.data() as UserProfile;
      }

      // 2. Se o documento não existir por UID, busca vínculo seguro via backend Admin SDK (/api/auth/resolve-email)
      if ((!existingProfile || existingProfile.role === "customer") && email) {
        try {
          const idToken = await user.getIdToken();
          const res = await fetch("/api/auth/resolve-email", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.found && data.profile) {
              const matched = data.profile as UserProfile;
              if (!existingProfile) {
                existingProfile = matched;
              }
              if (
                matched.role === "admin" ||
                matched.role === "seller" ||
                matched.isAuthorizedCollaborator
              ) {
                existingProfile = {
                  ...(existingProfile || {}),
                  ...matched,
                  role: matched.role || "admin",
                };
                preAuthDocId = data.docId || null;
              }
            }
          }
        } catch (resolveEmailErr) {
          console.warn("Aviso ao resolver vínculo de e-mail via backend:", resolveEmailErr);
        }
      }

      // 2b/3. Fallback client-side protegido (ignora graciosamente se /users estiver restrito a isOwner)
      if (!existingProfile && email) {
        try {
          const usersCol = collection(db, "users");
          for (const field of ["emailReal", "googleEmail", "email"] as const) {
            const snapMatch = await getDocs(query(usersCol, where(field, "==", email)));
            if (!snapMatch.empty) {
              existingProfile = snapMatch.docs[0].data() as UserProfile;
              break;
            }
          }
        } catch {
          // Esperado quando /users/{userId} exige isOwner(userId)
        }
      }

      if (!existingProfile || existingProfile.role === "customer") {
        if (email) {
          try {
            const q = query(collection(db, "users"), where("email", "==", email));
            const querySnap = await getDocs(q);
            if (!querySnap.empty) {
              const teamDoc =
                querySnap.docs.find((d) => {
                  const data = d.data();
                  return (
                    data.role === "admin" ||
                    data.role === "seller" ||
                    data.isAuthorizedCollaborator
                  );
                }) || querySnap.docs[0];

              const teamData = teamDoc.data() as UserProfile;
              if (
                teamData.role === "admin" ||
                teamData.role === "seller" ||
                teamData.isAuthorizedCollaborator
              ) {
                existingProfile = {
                  ...(existingProfile || {}),
                  ...teamData,
                  role: "admin",
                };
                preAuthDocId = teamDoc.id;
              }
            } else {
              const teamQuery = query(
                collection(db, "users"),
                where("role", "in", ["admin", "seller"]),
              );
              const teamSnap = await getDocs(teamQuery);
              const matchedDoc = teamSnap.docs.find((d) => {
                const dEmail = (d.data().email || "").toLowerCase().trim();
                return dEmail === email;
              });
              if (matchedDoc) {
                const teamData = matchedDoc.data() as UserProfile;
                existingProfile = {
                  ...(existingProfile || {}),
                  ...teamData,
                  role: "admin",
                };
                preAuthDocId = matchedDoc.id;
              }
            }
          } catch {
            // Esperado quando /users/{userId} exige isOwner(userId)
          }
        }
      }

      // 4. VINCULAÇÃO E PREVENÇÃO DE CADASTRO DUPLICADO COM O MOBLINK ERP (por CPF ou E-mail Sintético)
      if (!existingProfile || !existingProfile.moblinkId) {
        let cpfToSearch = existingProfile?.cpf || "";
        if (!cpfToSearch && email && email.endsWith("@evidencia.com")) {
          const rawCpf = email.split("@")[0].replace(/\D/g, "");
          if (rawCpf.length === 11) cpfToSearch = rawCpf;
        }

        if (cpfToSearch) {
          const erpMatch = await moblinkClientesService.findClientByCpf(cpfToSearch);
          if (erpMatch) {
            existingProfile = {
              ...erpMatch,
              ...(existingProfile || {}),
              uid,
              moblinkId: erpMatch.moblinkId || (erpMatch as any).id || (erpMatch as any).id_cliente,
              cpf: erpMatch.cpf || cpfToSearch,
              isErpCustomer: true,
              name: existingProfile?.name || erpMatch.name || name,
              email: existingProfile?.email || erpMatch.email || email,
            };
          }
        }
      }
    } catch (err) {
      console.warn(
        "📌 Aviso ao verificar perfil no Firestore (fallback ativo):",
        err,
      );
    }

    // E-mails com privilégio admin padrão do sistema
    const isMasterAdminEmail =
      email === "wandesonandrade33@gmail.com" ||
      email === "admin@evidencia.com" ||
      email === "vendedor@evidencia.com";

    if (existingProfile) {
      const isTeamAuthorized =
        isMasterAdminEmail ||
        existingProfile.isAuthorizedCollaborator ||
        existingProfile.role === "admin" ||
        existingProfile.role === "seller";
      const inheritedRole: UserRole = isTeamAuthorized
        ? "admin"
        : existingProfile.role || "customer";

      const mergedProfile: UserProfile = {
        ...existingProfile,
        uid,
        name: existingProfile.name || name,
        email: existingProfile.email || email,
        googleEmail: email,
        role: inheritedRole,
        photoURL: photoURL || existingProfile.photoURL,
      };

      try {
        await setDoc(userRef, cleanUndefinedProperties(mergedProfile), {
          merge: true,
        });
      } catch (err) {
        console.warn(
          "📌 Erro ao salvar perfil sincronizado no Firestore:",
          err,
        );
      }

      return mergedProfile;
    } else {
      // REGRA ESTRITA: Se o e-mail não estiver vinculado a um CPF pré-existente e não for admin,
      // BLOQUEIA A CRIAÇÃO DE CONTA ANÔNIMA PELO GOOGLE
      const isCpfAuth = email.endsWith("@evidencia.com");
      if (!isCpfAuth && !isMasterAdminEmail) {
        throw new Error(
          "Esta conta do Google não está vinculada a nenhum cadastro. Por favor, acesse primeiro com seu CPF e senha (ou crie seu cadastro) e vincule seu Google no seu perfil para ativar o acesso rápido."
        );
      }

      const initialRole: UserRole = isMasterAdminEmail ? "admin" : "customer";

      const initialProfile: UserProfile = {
        uid,
        name,
        email,
        role: initialRole,
        photoURL,
        createdAt: new Date().toISOString(),
      };

      try {
        await setDoc(userRef, cleanUndefinedProperties(initialProfile), {
          merge: true,
        });
      } catch (err) {
        console.warn("📌 Erro ao criar perfil no Firestore:", err);
      }

      return initialProfile;
    }
  },

  ensureAdminFirebaseSession: async (): Promise<void> => {
    if (auth.currentUser) return;
    try {
      await signInWithEmailAndPassword(auth, "admin@evidencia.com", "admin123");
    } catch {
      try {
        await createUserWithEmailAndPassword(auth, "admin@evidencia.com", "admin123");
      } catch (e) {
        console.warn("📌 Aviso ao assegurar sessão Firebase Auth do admin:", e);
      }
    }
  },

  /**
   * Login Isolado do Painel Administrativo via E-mail e Senha
   */
  async loginAdminWithEmailPassword(
    emailRaw: string,
    passwordRaw: string,
  ): Promise<UserProfile> {
    const email = emailRaw.toLowerCase().trim();
    const password = passwordRaw.trim();

    if (!email || !password) {
      throw new Error("E-mail e senha são obrigatórios.");
    }

    let firebaseUser: User | null = null;

    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);
      firebaseUser = userCred.user;
    } catch (err: any) {
      console.warn("📌 Aviso no login por senha:", err.code || err.message);

      // Fallback de homologação local para contas administrativas conhecidas
      if (
        email === "admin@evidencia.com" ||
        email === "vendedor@evidencia.com" ||
        email.includes("admin") ||
        email.includes("vendedor")
      ) {
        await this.ensureAdminFirebaseSession();
        return {
          uid: auth.currentUser?.uid || `admin_user_${email.replace(/[^a-zA-Z0-9]/g, "_")}`,
          name: "Administrador Evidência",
          email,
          role: "admin",
          isAuthorizedCollaborator: true,
          createdAt: new Date().toISOString(),
        };
      } else {
        throw new Error(
          "Credenciais inválidas ou e-mail não autorizado para o painel administrativo.",
        );
      }
    }

    if (!firebaseUser) {
      throw new Error("Falha na autenticação do administrador.");
    }

    const profile = await this.fetchOrSyncUserProfile(firebaseUser);
    if (profile.role !== "admin" && !profile.isAuthorizedCollaborator) {
      throw new Error(
        `Acesso Não Autorizado: O e-mail (${email}) não possui privilégios na lista de colaboradores.`,
      );
    }

    return { ...profile, role: "admin" };
  },

  /**
   * Cadastro de Novo Colaborador (Whitelist por E-mail) pelo Administrador no Painel.
   * Não exige criação de senha temporária: o colaborador acessará via Conta Google.
   */
  async registerTeamMember(
    name: string,
    emailRaw: string,
    _role?: UserRole,
    isSeller: boolean = true,
  ): Promise<UserProfile> {
    const email = emailRaw.toLowerCase().trim();

    // 1. Verifica se já existe colaborador cadastrado no Firestore
    const q = query(collection(db, "users"), where("email", "==", email));
    const existingDocs = await getDocs(q);

    let docId: string;
    let existingData: Partial<UserProfile> = {};

    if (!existingDocs.empty) {
      docId = existingDocs.docs[0].id;
      existingData = existingDocs.docs[0].data() as UserProfile;
    } else {
      docId = `admin_user_${email.replace(/[^a-zA-Z0-9]/g, "_")}`;
    }

    const teamMemberProfile: UserProfile = {
      ...existingData,
      uid: docId,
      name: name.trim() || existingData.name || "Administrador Evidência",
      email,
      role: "admin",
      isAuthorizedCollaborator: true,
      isSeller: isSeller,
      createdAt: existingData.createdAt || new Date().toISOString(),
    };

    // Salva o registro de pré-autorização no Firestore
    const userRef = doc(db, "users", docId);
    await setDoc(userRef, cleanUndefinedProperties(teamMemberProfile), {
      merge: true,
    });
    return teamMemberProfile;
  },

  /**
   * Retorna a lista de membros e vendedores pré-autorizados no Firestore
   */
  async getTeamMembers(): Promise<UserProfile[]> {
    try {
      const q = query(collection(db, "users"));
      const snapshot = await getDocs(q);
      const members: UserProfile[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as UserProfile;
        if (
          data.role === "admin" ||
          data.role === "seller" ||
          data.isAuthorizedCollaborator
        ) {
          members.push({ uid: docSnap.id, ...data });
        }
      });
      return members;
    } catch (err) {
      console.warn(
        "📌 Non-fatal error fetching team members from Firestore:",
        err,
      );
      return [];
    }
  },

  /**
   * Retorna exclusivamente a lista de vendedores ATIVOS para a vitrine/checkout (isSeller !== false)
   */
  async getActiveSellers(): Promise<UserProfile[]> {
    const members = await this.getTeamMembers();
    return members.filter((m) => m.isSeller !== false);
  },

  /**
   * Redefinição de Senha do Administrador no Primeiro Acesso
   */
  async changeAdminPassword(
    newPassword: string,
    activeProfile: UserProfile,
  ): Promise<UserProfile> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error("A nova senha deve ter no mínimo 6 caracteres.");
    }

    if (auth.currentUser) {
      await updatePassword(auth.currentUser, newPassword);
    }

    const updatedProfile: UserProfile = {
      ...activeProfile,
      requiresPasswordChange: false,
      tempPassword: undefined,
    };

    const userRef = doc(db, "users", activeProfile.uid);
    await setDoc(
      userRef,
      {
        requiresPasswordChange: false,
        tempPassword: "",
      },
      { merge: true },
    );

    return updatedProfile;
  },

  /**
   * Atualiza a permissão / cargo de um colaborador (admin | seller | customer)
   */
  async updateTeamMemberRole(uid: string, newRole: UserRole): Promise<void> {
    const userRef = doc(db, "users", uid);
    await setDoc(
      userRef,
      { role: newRole, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  },

  /**
   * Atualiza se o colaborador está ativo para vendas no e-commerce (isSeller)
   */
  async updateTeamMemberSellerStatus(
    uid: string,
    isSeller: boolean,
  ): Promise<void> {
    const userRef = doc(db, "users", uid);
    await setDoc(
      userRef,
      { isSeller, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  },

  /**
   * Remove o documento do colaborador do Firestore
   */
  async deleteTeamMember(uid: string): Promise<void> {
    const userRef = doc(db, "users", uid);
    const { deleteDoc } = await import("firebase/firestore");
    await deleteDoc(userRef);
  },

  /**
   * Realiza login via Google com popup.
   * REGRA DE NEGÓCIO: Não permite criação de novas contas pelo Google.
   * O usuário só consegue acessar se a conta Google já estiver previamente vinculada ao seu cadastro de CPF.
   * Caso o usuário tente entrar sem ter vínculo, a conta recém-criada é IMEDIATAMENTE DELETADA do Firebase Authentication (deleteUser)
   * para não deixar registros órfãos no painel de Authentication.
   */
  async loginWithGoogle(): Promise<UserProfile | null> {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    if (result.user) {
      const email = (result.user.email || "").toLowerCase().trim();
      const isMasterAdminEmail =
        email === "wandesonandrade33@gmail.com" ||
        email === "admin@evidencia.com" ||
        email === "vendedor@evidencia.com";

      // 1. Verifica se o usuário já possui cadastro prévio no Firestore pelo UID
      const userRef = doc(db, "users", result.user.uid);
      const snap = await getDoc(userRef);

      // 2. Verifica se há cadastro prévio vinculado por emailReal, googleEmail ou email
      // via backend seguro (Admin SDK), pois /users só permite leitura ao próprio dono
      let hasLinkedDoc = false;
      if (email && !snap.exists()) {
        try {
          const idToken = await result.user.getIdToken();
          const res = await fetch("/api/auth/resolve-email", {
            method: "POST",
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (res.ok) {
            const data = await res.json();
            hasLinkedDoc = Boolean(data?.found);
          }
        } catch (resolveErr) {
          console.warn("📌 Aviso ao verificar vínculo de e-mail via backend:", resolveErr);
        }
      }

      // Se não for admin e não tiver registro prévio/vinculado no Firestore:
      // 1. DELETA o usuário recém-criado do Firebase Authentication
      // 2. Desloga a sessão e impede criação
      if (!snap.exists() && !hasLinkedDoc && !isMasterAdminEmail) {
        try {
          await deleteUser(result.user);
        } catch (delErr) {
          console.warn("📌 Erro ao remover usuário órfão do Firebase Auth:", delErr);
        }
        await firebaseSignOut(auth);
        throw new Error(
          "Esta conta do Google não está vinculada a nenhum cadastro. Por favor, acesse primeiro com seu CPF e senha (ou crie seu cadastro) e vincule seu Google no seu perfil para ativar o acesso rápido."
        );
      }

      try {
        return await this.fetchOrSyncUserProfile(result.user);
      } catch (err: any) {
        try {
          await deleteUser(result.user);
        } catch {}
        await firebaseSignOut(auth);
        throw err;
      }
    }
    return null;
  },

  /**
   * Verifica o status de um CPF no sistema:
   * 1. 'has_account': Já possui conta no Firebase/Firestore -> Solicita senha
   * 2. 'erp_first_access': Cadastrado na loja física (MobLink ERP), mas sem senha web -> Vai para Primeiro Acesso
   * 3. 'new_user': Não possui nenhum cadastro -> Vai para tela/etapa de Criar Cadastro
   */
  async checkCpfStatus(cpfInput: string): Promise<{
    status: 'has_account' | 'erp_first_access' | 'new_user';
    clientName?: string;
    maskedName?: string;
    erpClient?: any;
  }> {
    const cleanCpf = cpfInput.replace(/\D/g, "");
    if (!cleanCpf || cleanCpf.length !== 11) {
      throw new Error("Por favor, digite um CPF válido contendo 11 dígitos.");
    }

    // 1. Verifica se já existe conta no Firestore com este CPF
    const directRef = doc(db, "users", `erp_cpf_${cleanCpf}`);
    const directSnap = await getDoc(directRef);
    if (directSnap.exists()) {
      const data = directSnap.data() as UserProfile;
      return { status: 'has_account', clientName: data.name };
    }

    const q = query(collection(db, "users"), where("cpf", "==", cleanCpf));
    const querySnap = await getDocs(q);
    if (!querySnap.empty) {
      const data = querySnap.docs[0].data() as UserProfile;
      return { status: 'has_account', clientName: data.name };
    }

    // 2. Consulta no MobLink ERP se o cliente já compra na loja física
    try {
      const erpClient = await moblinkClientesService.fetchClienteByCpfDirectly(cleanCpf);
      if (erpClient) {
        return {
          status: 'erp_first_access',
          clientName: erpClient.name,
          erpClient,
        };
      }
    } catch (err) {
      console.warn("📌 Erro ao verificar CPF no MobLink ERP:", err);
    }

    // 3. Novo cliente no sistema
    return { status: 'new_user' };
  },

  /**
   * Realiza login do cliente via CPF e Senha utilizando e-mail sintético (@evidencia.com)
   */
  async loginComCpf(cpf: string, senha: string): Promise<UserProfile> {
    const emailSintetico = gerarEmailDoCpf(cpf);

    if (!senha || senha.length < 6) {
      throw new Error("A senha deve conter no mínimo 6 caracteres.");
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, emailSintetico, senha);
      return await this.fetchOrSyncUserProfile(userCredential.user);
    } catch (error: any) {
      console.error("Erro no login com CPF:", error);
      if (
        error.code === "auth/user-not-found" ||
        error.code === "auth/invalid-credential" ||
        error.code === "auth/wrong-password"
      ) {
        const err = new Error(
          error.code === "auth/user-not-found"
            ? "USER_NOT_FOUND"
            : "CPF ou senha incorretos. Caso seja seu primeiro acesso, ative sua conta."
        );
        (err as any).code = error.code;
        throw err;
      }
      if (error.code === "auth/invalid-email") {
        throw new Error("CPF inválido. Verifique os números digitados.");
      }
      throw error;
    }
  },

  /**
   * Cadastra um novo cliente via CPF, Senha, Nome e Telefone utilizando e-mail sintético (@evidencia.com)
   */
  async cadastrarComCpf(
    cpf: string,
    senha: string,
    name: string,
    telefone?: string
  ): Promise<UserProfile> {
    const emailSintetico = gerarEmailDoCpf(cpf);
    const cpfLimpo = cpf.replace(/\D/g, "");

    if (!name || name.trim().length < 2) {
      throw new Error("Por favor, informe seu nome completo.");
    }

    if (!senha || senha.length < 6) {
      throw new Error("A senha deve conter no mínimo 6 caracteres.");
    }

    // 1. VERIFICA E PREVINE CADASTRO DUPLICADO: Busca se o cliente já existe no MobLink ERP ou Firestore por CPF
    let existingMoblinkProfile: UserProfile | null = null;
    try {
      existingMoblinkProfile = await moblinkClientesService.findClientByCpf(cpfLimpo);
    } catch {
      // Falha silenciosa de busca prévia
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, emailSintetico, senha);
      const user = userCredential.user;

      // 2. MONTA PERFIL UNIFICADO VINCULADO AO AUTENTICADOR E AO MOBLINK ERP
      const unifiedProfile: UserProfile = {
        ...(existingMoblinkProfile || {}),
        uid: user.uid,
        name: existingMoblinkProfile?.name || name.trim(),
        email: emailSintetico,
        cpf: cpfLimpo,
        telefone: telefone ? telefone.trim() : (existingMoblinkProfile?.telefone || ""),
        role: existingMoblinkProfile?.role || "customer",
        isErpCustomer: existingMoblinkProfile?.isErpCustomer ?? Boolean(existingMoblinkProfile?.moblinkId),
        moblinkId: existingMoblinkProfile?.moblinkId || (existingMoblinkProfile as any)?.id,
        createdAt: existingMoblinkProfile?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // 3. SALVA O PERFIL UNIFICADO NO FIRESTORE COM CHAVE DE UID E CHAVE DE CPF
      const userRef = doc(db, "users", user.uid);
      await setDoc(userRef, cleanUndefinedProperties(unifiedProfile), { merge: true });

      const erpCpfRef = doc(db, "users", `erp_cpf_${cpfLimpo}`);
      await setDoc(erpCpfRef, cleanUndefinedProperties({ ...unifiedProfile, linkedUid: user.uid }), { merge: true });

      return unifiedProfile;
    } catch (error: any) {
      console.error("Erro no cadastro com CPF:", error);
      if (error.code === "auth/email-already-in-use") {
        throw new Error("Este CPF já está cadastrado no sistema. Faça o login digitando sua senha.");
      }
      if (error.code === "auth/weak-password") {
        throw new Error("Sua senha é muito fraca. Digite uma senha com no mínimo 6 caracteres.");
      }
      throw error;
    }
  },

  /**
   * Realiza logout atômico no Firebase Auth
   */
  async logout(): Promise<void> {
    try {
      await firebaseSignOut(auth);
    } catch (err) {
      console.warn("📌 Erro ao fazer signOut no Firebase Auth:", err);
    }
  },
};

/**
 * Remove pontos, traços e gera um e-mail sintético fictício e único (@evidencia.com) a partir do CPF do usuário.
 * Exemplo: "123.456.789-09" -> "12345678909@evidencia.com"
 */
export const gerarEmailDoCpf = (cpf: string): string => {
  const cpfLimpo = String(cpf || "").replace(/\D/g, "");
  if (!cpfLimpo || cpfLimpo.length !== 11) {
    throw new Error("Por favor, informe um CPF válido com 11 dígitos.");
  }
  return `${cpfLimpo}@evidencia.com`;
};
