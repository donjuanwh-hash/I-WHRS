import readline from 'readline';
import {
  findUserById,
  findUserByNik,
  getAuthDb,
  getAuthSettings,
  getRecentPasswordHashes,
  hashPassword,
  normalizeNik,
  revokeAllUserSessions,
  savePasswordHashHistory,
  validatePasswordPolicy,
  writeAuditLog,
} from '../server/authDb';

function parseArgs(argv: string[]) {
  const [command, ...rest] = argv;
  const flags: Record<string, string> = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const val = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : 'true';
      flags[key] = val;
    }
  }
  return { command, flags };
}

function promptPassword(promptLabel: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    // Mask echoed characters if TTY
    const stdin = process.stdin as any;
    const stdout = process.stdout;
    if (stdin.isTTY) {
      stdout.write(promptLabel);
      let input = '';
      stdin.setRawMode(true);
      stdin.resume();
      stdin.setEncoding('utf8');
      const onData = (ch: string) => {
        if (ch === '\n' || ch === '\r' || ch === '\u0004') {
          stdin.setRawMode(false);
          stdin.removeListener('data', onData);
          stdout.write('\n');
          rl.close();
          resolve(input);
        } else if (ch === '\u0003') {
          process.exit(1);
        } else if (ch === '\u007f' || ch === '\b') {
          if (input.length > 0) input = input.slice(0, -1);
        } else {
          input += ch;
        }
      };
      stdin.on('data', onData);
    } else {
      rl.question(promptLabel, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
    }
  });
}

async function resolvePassword(flags: Record<string, string>, label: string): Promise<string> {
  if (flags.password) return flags.password;
  if (process.env.WHU_CLI_PASSWORD) return process.env.WHU_CLI_PASSWORD;
  const p1 = await promptPassword(`${label}: `);
  const p2 = await promptPassword(`Ulangi ${label}: `);
  if (p1 !== p2) {
    console.error('Gagal: Konfirmasi kata sandi tidak cocok.');
    process.exit(1);
  }
  return p1;
}

async function main() {
  getAuthDb();
  const settings = getAuthSettings();
  const { command, flags } = parseArgs(process.argv.slice(2));

  if (!command || command === 'help' || command === '--help') {
    console.log(`
WHU Operational CGK — Auth CLI (Server-Side)
Penggunaan:
  npm run auth:cli -- setup-admin [--nik 20243777] [--password <sandi_kuat>]
  npm run auth:cli -- reset-admin-password [--nik 20243777] [--password <sandi_baru>]
  npm run auth:cli -- activate-dept-head --nik <nik_konfirmasi> [--password <sandi_kuat>]
`);
    process.exit(0);
  }

  if (command === 'setup-admin') {
    const targetNik = normalizeNik(flags.nik || '20243777');
    const user = findUserByNik(targetNik);
    if (!user || !user.peran.includes('admin')) {
      console.error(`Gagal: Akun Administrator dengan NIK ${targetNik} tidak ditemukan.`);
      process.exit(1);
    }
    const password = await resolvePassword(flags, 'Kata sandi baru Administrator');
    const validation = await validatePasswordPolicy(password, {
      nik: user.nik,
      username: user.username,
      nama: user.nama,
      minLength: settings.min_password_length,
    });
    if (!validation.valid) {
      console.error('Gagal validasi kata sandi:', validation.errors.join(' '));
      process.exit(1);
    }

    const hash = await hashPassword(password);
    const nowIso = new Date().toISOString();
    const db = getAuthDb();
    db.prepare(`
      UPDATE users SET
        hash_password = ?,
        status = 'aktif',
        wajib_ganti_password = 0,
        batas_aktivasi_at = NULL,
        login_gagal_berturut = 0,
        terkunci_hingga = NULL,
        password_changed_at = ?,
        updated_at = ?
      WHERE id = ?
    `).run(hash, nowIso, nowIso, user.id);

    savePasswordHashHistory(user.id, hash);
    revokeAllUserSessions(user.id);
    writeAuditLog({
      userId: user.id,
      nik: user.nik,
      nama: user.nama,
      aksi: 'AKUN_DIAKTIFKAN',
      modul: 'auth_cli',
      recordId: user.id,
      detail: `Administrator (${user.nama}) diaktifkan via CLI dengan kata sandi pilihan sendiri.`,
      ipAddress: 'local-cli',
      userAgent: 'whu-auth-cli',
    });

    console.log(`Sukses: Akun Administrator ${user.nama} (NIK ${user.nik}) aktif dan siap digunakan.`);
    process.exit(0);
  }

  if (command === 'reset-admin-password') {
    const targetNik = normalizeNik(flags.nik || '20243777');
    const user = findUserByNik(targetNik);
    if (!user || !user.peran.includes('admin')) {
      console.error(`Gagal: Akun Administrator dengan NIK ${targetNik} tidak ditemukan.`);
      process.exit(1);
    }
    const password = await resolvePassword(flags, 'Kata sandi recovery Administrator');
    const disallowedHashes = getRecentPasswordHashes(user.id, 5);
    const validation = await validatePasswordPolicy(password, {
      nik: user.nik,
      username: user.username,
      nama: user.nama,
      minLength: settings.min_password_length,
      disallowedHashes,
    });
    if (!validation.valid) {
      console.error('Gagal validasi kata sandi:', validation.errors.join(' '));
      process.exit(1);
    }

    const hash = await hashPassword(password);
    const nowIso = new Date().toISOString();
    const db = getAuthDb();
    db.prepare(`
      UPDATE users SET
        hash_password = ?,
        status = 'aktif',
        wajib_ganti_password = 0,
        batas_aktivasi_at = NULL,
        login_gagal_berturut = 0,
        terkunci_hingga = NULL,
        password_changed_at = ?,
        updated_at = ?
      WHERE id = ?
    `).run(hash, nowIso, nowIso, user.id);

    savePasswordHashHistory(user.id, hash);
    revokeAllUserSessions(user.id);
    writeAuditLog({
      userId: user.id,
      nik: user.nik,
      nama: user.nama,
      aksi: 'RESET_PASSWORD',
      modul: 'auth_cli',
      recordId: user.id,
      detail: `Recovery reset password Administrator (${user.nama}) via CLI; semua sesi lama dicabut.`,
      ipAddress: 'local-cli',
      userAgent: 'whu-auth-cli',
    });

    console.log(`Sukses: Kata sandi Administrator ${user.nama} berhasil direset dan semua sesi lama dicabut.`);
    process.exit(0);
  }

  if (command === 'activate-dept-head') {
    const targetNik = normalizeNik(flags.nik || '');
    if (!targetNik || targetNik.length < 4) {
      console.error('Gagal: Sertakan --nik <nik_konfirmasi> yang valid untuk Department Head.');
      process.exit(1);
    }
    const deptHead = findUserById('cgk-rachmaditya');
    if (!deptHead) {
      console.error('Gagal: Data personel Department Head tidak ditemukan.');
      process.exit(1);
    }
    const conflict = findUserByNik(targetNik);
    if (conflict && conflict.id !== deptHead.id) {
      console.error(`Gagal: NIK ${targetNik} sudah dipakai oleh ${conflict.nama}.`);
      process.exit(1);
    }

    const password = await resolvePassword(flags, 'Kata sandi awal Department Head');
    const validation = await validatePasswordPolicy(password, {
      nik: targetNik,
      username: targetNik.toLowerCase(),
      nama: deptHead.nama,
      minLength: settings.min_password_length,
    });
    if (!validation.valid) {
      console.error('Gagal validasi kata sandi:', validation.errors.join(' '));
      process.exit(1);
    }

    const hash = await hashPassword(password);
    const nowIso = new Date().toISOString();
    const db = getAuthDb();
    db.prepare(`
      UPDATE users SET
        nik = ?,
        username = ?,
        email = ?,
        hash_password = ?,
        status = 'aktif',
        wajib_ganti_password = 0,
        batas_aktivasi_at = NULL,
        login_gagal_berturut = 0,
        terkunci_hingga = NULL,
        password_changed_at = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      targetNik,
      targetNik.toLowerCase(),
      `${targetNik.toLowerCase()}@whu.internal`,
      hash,
      nowIso,
      nowIso,
      deptHead.id
    );

    savePasswordHashHistory(deptHead.id, hash);
    revokeAllUserSessions(deptHead.id);
    writeAuditLog({
      userId: deptHead.id,
      nik: targetNik,
      nama: deptHead.nama,
      aksi: 'AKUN_DIAKTIFKAN',
      modul: 'auth_cli',
      recordId: deptHead.id,
      detail: `Department Head (${deptHead.nama}) diaktifkan via CLI setelah konfirmasi NIK.`,
      ipAddress: 'local-cli',
      userAgent: 'whu-auth-cli',
    });

    console.log(`Sukses: Department Head ${deptHead.nama} (NIK ${targetNik}) aktif.`);
    process.exit(0);
  }

  console.error(`Perintah tidak dikenal: ${command}. Jalankan "npm run auth:cli -- help".`);
  process.exit(1);
}

main().catch((err) => {
  console.error('Error CLI:', err?.message || err);
  process.exit(1);
});
