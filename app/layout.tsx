import "./globals.css";
import {AppRouterCacheProvider} from "@mui/material-nextjs/v13-appRouter";
import {Roboto} from "next/font/google";
import {ThemeProvider} from "@mui/material/styles";
import theme from "@/theme/theme";
import Navbar from "@/components/Navbar/Navbar";
import {ToastContainer} from "react-toastify";
import {Box, Container, Typography} from "@mui/material";
import Script from "next/script";
import {Metadata} from "next";
import {getSession, getUserConsolidation} from "@/lib/session";
import RealtimeProvider from "@/components/Providers/RealtimeProvider";
import LoginButton from "@/components/Navbar/LoginButton";

const roboto = Roboto({
  weight: ['300', '400', '500', '700'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-roboto',
});

export const metadata: Metadata = {
    title: 'IDS',
    description: 'vZDC IDS',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {

    const session = await getSession();
    const myRadarConsolidation = session && await getUserConsolidation(session.user.id);

  return (
    <html lang="en" className={roboto.variable}>
      <body>
          <AppRouterCacheProvider>
              <ThemeProvider theme={theme}>
                  <RealtimeProvider>
                      <Navbar activeConsol={myRadarConsolidation} />
                      <Container maxWidth="xl" sx={{display: {xs: 'inherit', lg: 'none'}, m: 2,}}>
                          <Typography variant="h6" textAlign="center">The I.D.S. is not made for smaller screen sizes. Please
                              increase your screen size or zoom out to access the IDS.</Typography>
                          <Box sx={{textAlign: 'center', m: 2,}}>
                              <LoginButton/>
                          </Box>
                      </Container>
                      <Container maxWidth="xl" sx={{display: {xs: 'none', lg: 'inherit'},}}>
                          {children}
                          <Script
                              src="https://rybbit.vzdc.org/api/script.js"
                              data-site-id={process.env.NEXT_PUBLIC_RYBBIT_SITE_ID}
                              strategy="afterInteractive"
                          />
                      </Container>
                      <ToastContainer theme="dark" autoClose={1000} />
                  </RealtimeProvider>
              </ThemeProvider>
          </AppRouterCacheProvider>
      </body>
    </html>
  );
}
