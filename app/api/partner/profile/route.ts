import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcrypt';
import { auth } from '@/auth';
import { Prefecture } from '@/src/generated/prisma/enums';
import type { Prisma } from '@/src/generated/prisma/client';

const optionalText = z.string().optional();
const nullableText = z.string().nullish();
const profilePatchSchema = z.object({
  companyName: optionalText,
  representativeName: optionalText,
  phone: optionalText,
  fax: nullableText,
  website: nullableText,
  address: optionalText,
  businessHours: nullableText,
  holidays: nullableText,
  businessContent: optionalText,
  appeal: optionalText,
  loginEmail: nullableText,
  newPassword: nullableText,
  serviceAreas: z.array(z.enum(Prefecture)).nullish(),
  invoiceRegistrationNumber: nullableText,
  bankName: nullableText,
  bankBranchName: nullableText,
  bankAccountType: nullableText,
  bankAccountNumber: nullableText,
  bankAccountHolder: nullableText,
  monthlyDesiredLeads: z.number().int().nullish(),
});

function emptyToNull(value: string | null | undefined) {
  return value === '' ? null : value;
}

// GET: 加盟店の会社情報を取得
export async function GET() {
  try {
    // 認証チェック（middlewareで行われるが、partnerIdの取得のため）
    const session = await auth();
    if (!session || session.user.userType !== 'partner') {
      return NextResponse.json({
        success: false,
        error: 'ログインが必要です'
      }, { status: 401 });
    }
    const partnerId = parseInt(session.user.id);

    const partner = await prisma.partners.findUnique({
      where: { id: partnerId },
      include: {
        partner_details: true,
        partner_prefectures: true,
        _count: {
          select: {
            referrals: true
          }
        }
      }
    });

    if (!partner) {
      return NextResponse.json({
        success: false,
        error: '加盟店情報が見つかりません'
      }, { status: 404 });
    }

    const profileData = {
      id: partner.id,
      companyName: partner.partner_details?.company_name || '',
      representativeName: partner.partner_details?.representative_name || '',
      phone: partner.partner_details?.phone_number || '',
      fax: partner.partner_details?.fax_number || '',
      website: partner.partner_details?.website_url || '',
      address: partner.partner_details?.address || '',
      businessHours: partner.partner_details?.business_hours || '',
      holidays: partner.partner_details?.closed_days || '',
      businessContent: partner.partner_details?.business_description || '',
      appeal: partner.partner_details?.appeal_text || '',
      loginEmail: partner.login_email,
      rating: 0,
      reviewCount: 0,
      workCount: partner._count.referrals,
      serviceAreas: partner.partner_prefectures.map(pp => pp.supported_prefecture),
      invoiceRegistrationNumber: partner.partner_details?.invoice_registration_number || '',
      bankName: partner.partner_details?.bank_name || '',
      bankBranchName: partner.partner_details?.bank_branch_name || '',
      bankAccountType: partner.partner_details?.bank_account_type || '',
      bankAccountNumber: partner.partner_details?.bank_account_number || '',
      bankAccountHolder: partner.partner_details?.bank_account_holder || '',
      depositBalance: partner.deposit_balance,
      monthlyDesiredLeads: partner.monthly_desired_leads ?? 0
    };

    return NextResponse.json({
      success: true,
      data: profileData
    });

  } catch (error) {
    console.error('Profile fetch error:', error);
    return NextResponse.json({
      success: false,
      error: 'プロフィール情報の取得に失敗しました'
    }, { status: 500 });
  }
}

// PATCH: 加盟店の会社情報を更新
export async function PATCH(request: NextRequest) {
  try {
    // 認証チェック（middlewareで行われるが、partnerIdの取得のため）
    const session = await auth();
    if (!session || session.user.userType !== 'partner') {
      return NextResponse.json({
        success: false,
        error: 'ログインが必要です'
      }, { status: 401 });
    }
    const currentPartnerId = parseInt(session.user.id);

    const body = await request.json().catch(() => null);
    const parsed = profilePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({
        success: false,
        error: '会社情報の入力内容を確認してください',
      }, { status: 400 });
    }
    const {
      companyName,
      representativeName,
      phone,
      fax,
      website,
      address,
      businessHours,
      holidays,
      businessContent,
      appeal,
      loginEmail,
      newPassword,
      serviceAreas,
      invoiceRegistrationNumber,
      bankName,
      bankBranchName,
      bankAccountType,
      bankAccountNumber,
      bankAccountHolder,
      monthlyDesiredLeads
    } = parsed.data;

    // パートナーの存在確認
    const partner = await prisma.partners.findUnique({
      where: { id: currentPartnerId },
      include: { partner_details: true }
    });

    if (!partner) {
      return NextResponse.json({
        success: false,
        error: '加盟店情報が見つかりません'
      }, { status: 404 });
    }

    // partnersテーブルの更新（パスワード、ログインメールアドレス、月間希望件数）
    const partnersUpdateData: Prisma.partnersUpdateInput = {};

    if (newPassword && newPassword.trim() !== '') {
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      partnersUpdateData.password_hash = hashedPassword;
    }

    if (monthlyDesiredLeads !== undefined) {
      partnersUpdateData.monthly_desired_leads = monthlyDesiredLeads === 0 ? null : monthlyDesiredLeads;
    }

    if (loginEmail && loginEmail !== partner.login_email) {
      // 既に使用されていないか確認
      const existingPartner = await prisma.partners.findFirst({
        where: {
          login_email: loginEmail,
          id: { not: currentPartnerId }
        }
      });

      if (existingPartner) {
        return NextResponse.json({
          success: false,
          error: 'このログインメールアドレスは既に使用されています'
        }, { status: 400 });
      }

      partnersUpdateData.login_email = loginEmail;
    }

    const detailsUpdateData: Prisma.partner_detailsUpdateInput = {
      company_name: companyName,
      representative_name: representativeName,
      phone_number: phone,
      fax_number: emptyToNull(fax),
      website_url: emptyToNull(website),
      address,
      business_hours: emptyToNull(businessHours),
      closed_days: emptyToNull(holidays),
      business_description: businessContent,
      appeal_text: appeal,
      invoice_registration_number: emptyToNull(invoiceRegistrationNumber),
      bank_name: emptyToNull(bankName),
      bank_branch_name: emptyToNull(bankBranchName),
      bank_account_type: emptyToNull(bankAccountType),
      bank_account_number: emptyToNull(bankAccountNumber),
      bank_account_holder: emptyToNull(bankAccountHolder),
    };

    const updatedPartner = await prisma.$transaction(async (tx) => {
      const updatedAt = new Date();
      if (serviceAreas || Object.keys(partnersUpdateData).length > 0) {
        await tx.partners.update({
          where: { id: currentPartnerId },
          data: { ...partnersUpdateData, updated_at: updatedAt },
        });
      }

      if (partner.partner_details && Object.values(detailsUpdateData).some((value) => value !== undefined)) {
        await tx.partner_details.update({
          where: { partner_id: currentPartnerId },
          data: { ...detailsUpdateData, updated_at: updatedAt },
        });
      }

      if (serviceAreas) {
        await tx.partner_prefectures.deleteMany({
          where: { partner_id: currentPartnerId },
        });
        if (serviceAreas.length > 0) {
          await tx.partner_prefectures.createMany({
            data: [...new Set(serviceAreas)].map((area) => ({
              partner_id: currentPartnerId,
              supported_prefecture: area,
              updated_at: updatedAt,
            })),
          });
        }
      }

      return tx.partners.findUnique({
        where: { id: currentPartnerId },
        include: { partner_details: true },
        omit: { password_hash: true },
      });
    });

    return NextResponse.json({
      success: true,
      message: '会社情報を更新しました',
      data: updatedPartner
    });

  } catch (error) {
    console.error('Profile update error:', error);

    // Prisma unique constraint error
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({
        success: false,
        error: 'このログインメールアドレスは既に使用されています'
      }, { status: 400 });
    }

    return NextResponse.json({
      success: false,
      error: '会社情報の更新に失敗しました'
    }, { status: 500 });
  }
}
