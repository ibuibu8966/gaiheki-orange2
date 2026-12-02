import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const session = await auth();
  if (session?.user.userType !== 'admin') {
    return NextResponse.json({ error: '管理者権限が必要です' }, { status: session ? 403 : 401 });
  }

  const admin = await prisma.admin.findFirst({
    where: { id: Number(session.user.id), isActive: true },
    select: {
      id: true,
      username: true,
      email: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!admin) {
    return NextResponse.json({ error: '認証が必要です' }, { status: 401 });
  }

  return NextResponse.json({ admin });
}
