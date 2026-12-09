import { AuthForm } from "../../components/AuthForm";

export const metadata = { title: "Sign in — Hyer Local" };

export default function LoginPage() {
  return <AuthForm mode="login" />;
}
