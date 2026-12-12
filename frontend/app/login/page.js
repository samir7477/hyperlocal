import { AuthForm } from "../../components/AuthForm";

export const metadata = { title: "Sign in — Hyper Local" };

export default function LoginPage() {
  return <AuthForm mode="login" />;
}
