import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { partnerRegistrationSchema } from '@/lib/validations/forms';

// POST: 加盟店申請を作成
export async function POST(request: Request) {
  try {
    const result = partnerRegistrationSchema.safeParse(await request.json().catch(() => null));
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.issues[0].message },
        { status: 400 }
      );
    }
    const { companyName, representativeName, address, phone, email, website, businessContent, appealPoints } = result.data;

    // 申請を作成
    const application = await prisma.partner_applications.create({
      data: {
        company_name: companyName,
        representative_name: representativeName,
        address: address,
        phone_number: phone,
        email: email,
        website_url: website || null,
        business_description: businessContent || '',
        self_pr: appealPoints || '',
        application_status: 'UNDER_REVIEW',
        updated_at: new Date()
      }
    });

    return NextResponse.json({
      success: true,
      data: {
        id: application.id,
        companyName: application.company_name
      }
    });

  } catch (error) {
    console.error('Partner application error:', error);
    return NextResponse.json(
      {
        success: false,
        error: '申請の送信に失敗しました',
      },
      { status: 500 }
    );
  }
}
