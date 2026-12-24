export default function RootLayout({ children }) {
    return (
        <html lang="en">
            <body>
                {children}
                <footer>
                    <a className="foot" href="/pricing">
                        Pricing
                    </a>
                    <a className="foot" href="/login">
                        Sign in
                    </a>
                </footer>
            </body>
        </html>
    );
}
