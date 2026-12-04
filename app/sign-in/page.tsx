import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, googleSignInEnabled } from "../../src/auth";
import { signInWithGoogle } from "../actions";
import { GoogleIcon } from "../icons";
import { SignInForm } from "./sign-in-form";
import { SignInModal } from "./sign-in-modal";
import styles from "./sign-in.module.css";

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  if (await auth.api.getSession({ headers: await headers() })) redirect("/");
  const { error, provider } = await searchParams;
  return (
    <SignInModal lead="Sign in with a link sent to your email." delayed>
      {error && (
        <p className={styles.notice} role="alert">
          {provider === "google"
            ? "Google sign-in didn't finish. Try again or sign in with an email link."
            : "This link has expired or was already used. Request a new one."}
        </p>
      )}
      <SignInForm />
      {googleSignInEnabled && (
        <>
          <p className={styles.or}>or</p>
          <form action={signInWithGoogle} className={styles.form}>
            <button className={styles.google}>
              <GoogleIcon />
              Continue with Google
            </button>
          </form>
        </>
      )}
    </SignInModal>
  );
}
