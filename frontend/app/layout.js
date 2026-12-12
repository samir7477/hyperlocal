import "./globals.css";
import { AppShell } from "../components/AppShell";
import { AuthProvider } from "../context/AuthContext";

export const metadata = {
  title: "Hyper Local — Lost & Found",
  description: "Help your community reconnect lost belongings with their owners.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  );
}
