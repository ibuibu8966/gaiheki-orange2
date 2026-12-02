import 'dotenv/config';
import { prisma } from '../lib/prisma';
import { AdminRole } from '../src/generated/prisma/enums';
import bcrypt from 'bcryptjs';

async function main() {
  console.log('🌱 Starting seed...');

  const existingAdmin = await prisma.admin.findUnique({
    where: { username: 'admin' },
    select: { id: true },
  });
  if (!existingAdmin) {
    const password = process.env.DEFAULT_ADMIN_PASSWORD;
    if (!password || password.length < 12 || Buffer.byteLength(password) > 72) {
      throw new Error('DEFAULT_ADMIN_PASSWORD に12文字以上・72バイト以内のパスワードを設定してください');
    }

    await prisma.admin.upsert({
      where: { username: 'admin' },
      update: {},
      create: {
        username: 'admin',
        email: process.env.DEFAULT_ADMIN_EMAIL || 'admin@gaiheki.com',
        passwordHash: await bcrypt.hash(password, 12),
        role: AdminRole.SUPER_ADMIN,
        isActive: true,
      },
    });
  }

  // 期限切れセッションのクリーンアップ
  const deletedSessions = await prisma.adminSession.deleteMany({
    where: {
      expiresAt: {
        lt: new Date(),
      },
    },
  });

  console.log(`🧹 期限切れセッション ${deletedSessions.count} 件を削除しました`);


  console.log('🎉 Seed完了!');
}

main()
  .catch((e) => {
    console.error('❌ Seedエラー:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });