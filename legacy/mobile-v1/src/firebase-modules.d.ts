declare module "firebase/auth" {
  export function getAuth(app?: any): any;
  export function signInAnonymously(auth: any): Promise<any>;
  export function createUserWithEmailAndPassword(auth: any, email: string, pass: string): Promise<any>;
  export function signInWithEmailAndPassword(auth: any, email: string, pass: string): Promise<any>;
  export function signOut(auth: any): Promise<void>;
  export function updateProfile(user: any, profile: { displayName?: string; photoURL?: string }): Promise<void>;
  export function onAuthStateChanged(auth: any, callback: (user: any) => void): () => void;
  export function connectAuthEmulator(auth: any, url: string, options?: any): void;
  export interface User {
    uid: string;
    email: string | null;
    displayName: string | null;
    isAnonymous: boolean;
  }
}

declare module "firebase/firestore" {
  export function getFirestore(app?: any): any;
  export function doc(db: any, ...pathSegments: string[]): any;
  export function getDoc(ref: any): Promise<any>;
  export function setDoc(ref: any, data: any, options?: any): Promise<void>;
  export function connectFirestoreEmulator(db: any, host: string, port: number): void;
}

declare module "firebase/storage" {
  export function getStorage(app?: any): any;
  export function connectStorageEmulator(storage: any, host: string, port: number): void;
}

declare module "firebase/functions" {
  export function getFunctions(app?: any): any;
  export function httpsCallable<I = any, O = any>(functions: any, name: string): (data: I) => Promise<{ data: O }>;
  export function connectFunctionsEmulator(functions: any, host: string, port: number): void;
}
