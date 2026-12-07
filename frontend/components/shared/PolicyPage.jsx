import { Navbar } from './Navbar';
import { Footer } from './Footer';
import styles from './PolicyPage.module.css';

export default function PolicyPage({ path, title, children }) {
  return (
    <>
      <Navbar currentPage={path} />
      <main className="services-main voiceed-page-background">
        <div className="container">
          <article className={styles.document}>
            <h1>{title}</h1>
            {children}
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
