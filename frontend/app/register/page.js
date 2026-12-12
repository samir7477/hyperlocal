import { AuthForm } from "../../components/AuthForm";

export const metadata = { title: "Create an account — Hyper Local" };

export default function RegisterPage() {
  return <AuthForm mode="register" />;
}
