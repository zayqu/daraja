"use server";

import { authProviders, signIn } from "@/auth";
import { safeRedirectPath } from "@/lib/password-crypto";

// The one social sign-in action behind every Google/Apple/LinkedIn button
// (sign in, sign up and the sign-in prompt on job pages). Both arguments come
// from the browser, so the provider must be one configured on this server and
// the return path must stay on Daraja.
export async function signInWithProvider(provider, callbackUrl) {
  if (!authProviders.includes(provider)) throw new Error("This sign-in method is not available.");
  await signIn(provider, { redirectTo: safeRedirectPath(callbackUrl, "/account") });
}
