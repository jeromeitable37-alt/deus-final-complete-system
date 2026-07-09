import './globals.css';

export const metadata = {
  title: 'DEUS Esports Clan System',
  description: 'Official DEUS Esports CODM clan website, member portal, and admin system.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
