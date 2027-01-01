const importedFiles = [
  'package.json (name: image-block-prompts)',
  'vite.config.ts',
  'ftp-upload.cjs',
  '.github/workflows/main.yml',
];

export default function App() {
  return (
    <main className="shell">
      <h1>Imageflow</h1>
      <p>
        The Vite development server is configured and running on port 3000.
        No application source files (<code>index.html</code> or <code>src/</code>)
        were present in the imported repository <code>ArtificialFiretiger/Imageflow</code>.
      </p>

      <h2>Imported files found</h2>
      <ul>
        {importedFiles.map((file) => (
          <li key={file}>
            <code>{file}</code>
          </li>
        ))}
      </ul>

      <h2>Migration notes</h2>
      <ul>
        <li>Removed <code>bun.lock</code> to normalize to npm.</li>
        <li>Removed uninstalled <code>@tailwindcss/vite</code> plugin from <code>vite.config.ts</code>.</li>
        <li>Configured <code>vite</code> dev and preview servers for <code>0.0.0.0:3000</code>.</li>
        <li>Extracted FTP variables from <code>ftp-upload.cjs</code> into <code>.env.example</code>.</li>
        <li>
          Note: <code>mysql2</code>, <code>express</code>, and <code>cors</code> are listed in{' '}
          <code>package.json</code>, but no backend source files were included in the import.
        </li>
      </ul>
    </main>
  );
}
