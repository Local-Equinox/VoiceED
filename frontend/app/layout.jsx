import '../styles/globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { LoadingProvider } from '@/components/shared/GlobalLoading';
import { ModalProvider } from '@/components/shared/GlobalModals';
import { ThemeFavicon } from '@/components/shared/ThemeFavicon';

export const metadata = {
  title: "VoiceED - Where Every Student's Voice Matters",
  description:
    'A student-driven platform that empowers learners to be heard, supported, and inspired.',
  // Default (blue) tab icon; ThemeFavicon swaps it to match the user's selected color.
  icons: {
    icon: [{ url: '/favicons/favicon-blue.png', type: 'image/png', sizes: '64x64' }],
    apple: [{ url: '/favicons/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css"
        />
      </head>
      <body className="blue-theme">
        <ThemeFavicon />
        <LoadingProvider>
          <AuthProvider>
            <ModalProvider>{children}</ModalProvider>
          </AuthProvider>
        </LoadingProvider>
      </body>
    </html>
  );
}
