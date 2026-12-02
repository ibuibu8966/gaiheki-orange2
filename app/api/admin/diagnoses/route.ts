import { NextResponse } from 'next/server';
import { ConstructionType, CurrentSituation, FloorArea, Prefecture, Prisma } from '@/src/generated/prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { generateDiagnosisNumber } from '@/lib/utils/diagnosisNumber';
import type { DiagnosisWhereInput } from '@/lib/types';
import { diagnosisFormSchema } from '@/lib/validations/forms';

const createDiagnosisSchema = diagnosisFormSchema.extend({
  prefecture: z.enum(Prefecture),
  floorArea: z.enum(FloorArea),
  currentSituation: z.enum(CurrentSituation),
  constructionType: z.enum(ConstructionType),
  inquiryType: z.string().max(50).optional(),
});

// POST: 診断依頼新規作成
export async function POST(request: Request) {
  try {
    const result = createDiagnosisSchema.safeParse(await request.json().catch(() => null));
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.issues[0].message },
        { status: 400 }
      );
    }

    const { name, phone, email, prefecture, floorArea, currentSituation, constructionType, inquiryType, remarks } = result.data;

    for (let attempt = 1; ; attempt++) {
      try {
        const diagnosis = await prisma.diagnosis_requests.create({
          data: {
            diagnosis_number: await generateDiagnosisNumber(),
            customer_name: name,
            customer_phone: phone,
            customer_email: email || null,
            prefecture,
            floor_area: floorArea,
            current_situation: currentSituation,
            construction_type: constructionType,
            inquiry_type: inquiryType || null,
            remarks: remarks || null,
            updated_at: new Date(),
          },
        });

        return NextResponse.json({
          success: true,
          data: { id: diagnosis.id, diagnosisNumber: diagnosis.diagnosis_number },
        });
      } catch (error) {
        if (attempt >= 5 || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
          throw error;
        }
      }
    }

  } catch (error) {
    console.error('Diagnosis creation error:', error);
    return NextResponse.json(
      {
        success: false,
        error: '診断依頼の作成に失敗しました'
      },
      { status: 500 }
    );
  }
}

// GET: 診断依頼一覧取得
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search');

    const where: DiagnosisWhereInput = {};

    // 検索条件（顧客情報はdiagnosis_requestsに直接保存）
    if (search) {
      where.OR = [
        { customer_name: { contains: search, mode: 'insensitive' } },
        { customer_email: { contains: search, mode: 'insensitive' } },
        { customer_phone: { contains: search, mode: 'insensitive' } }
      ];
    }

    const diagnoses = await prisma.diagnosis_requests.findMany({
      where,
      include: {
        designated_partner: {
          include: {
            partner_details: {
              select: {
                company_name: true
              }
            }
          }
        },
        referrals: {
          include: {
            partner: {
              include: {
                partner_details: {
                  select: {
                    company_name: true
                  }
                }
              }
            }
          }
        }
      },
      orderBy: {
        created_at: 'desc'
      }
    });

    const formattedDiagnoses = diagnoses.map(diag => {
      return {
        id: diag.id,
        diagnosisNumber: diag.diagnosis_number,
        customerName: diag.customer_name,
        customerEmail: diag.customer_email,
        customerPhone: diag.customer_phone,
        address: diag.customer_address,
        prefecture: diag.prefecture,
        floorArea: diag.floor_area,
        currentSituation: diag.current_situation,
        constructionType: diag.construction_type,
        designatedPartnerId: diag.designated_partner_id || null,
        designatedPartnerName: diag.designated_partner?.partner_details?.company_name || null,
        referralCount: diag.referrals.length,
        referrals: diag.referrals.map(r => ({
          id: r.id,
          partnerId: r.partner_id,
          partnerName: r.partner.partner_details?.company_name || '未設定',
          referralFee: r.referral_fee,
          emailSent: r.email_sent
        })),
        createdAt: diag.created_at.toISOString().split('T')[0],
        // ヒアリング情報
        customerEnthusiasm: diag.customer_enthusiasm,
        desiredPartnerCount: diag.desired_partner_count,
        referralFee: diag.referral_fee,
        adminNote: diag.admin_note,
        // 問い合わせ内容・備考
        inquiryType: diag.inquiry_type,
        remarks: diag.remarks
      };
    });

    return NextResponse.json({
      success: true,
      data: formattedDiagnoses,
      count: formattedDiagnoses.length
    });

  } catch (error) {
    console.error('Diagnoses fetch error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch diagnoses',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

// PATCH: 診断依頼更新
export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const {
      id,
      // 顧客情報
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
      // ヒアリング情報
      customerEnthusiasm,
      desiredPartnerCount,
      referralFee,
      adminNote,
      // 診断情報
      prefecture,
      floorArea,
      currentSituation,
      constructionType,
      // 問い合わせ内容・備考
      inquiryType,
      remarks
    } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Diagnosis ID is required' },
        { status: 400 }
      );
    }

    // 更新データを構築
    const updateData: Record<string, unknown> = {
      updated_at: new Date()
    };

    // 顧客情報
    if (customerName !== undefined) updateData.customer_name = customerName;
    if (customerEmail !== undefined) updateData.customer_email = customerEmail || null;
    if (customerPhone !== undefined) updateData.customer_phone = customerPhone;
    if (customerAddress !== undefined) updateData.customer_address = customerAddress || null;
    // ヒアリング情報
    if (customerEnthusiasm !== undefined) updateData.customer_enthusiasm = customerEnthusiasm;
    if (desiredPartnerCount !== undefined) updateData.desired_partner_count = desiredPartnerCount;
    if (referralFee !== undefined) updateData.referral_fee = referralFee;
    if (adminNote !== undefined) updateData.admin_note = adminNote || null;
    // 診断情報
    if (prefecture !== undefined) updateData.prefecture = prefecture;
    if (floorArea !== undefined) updateData.floor_area = floorArea;
    if (currentSituation !== undefined) updateData.current_situation = currentSituation;
    if (constructionType !== undefined) updateData.construction_type = constructionType;
    // 問い合わせ内容・備考
    if (inquiryType !== undefined) updateData.inquiry_type = inquiryType || null;
    if (remarks !== undefined) updateData.remarks = remarks || null;

    const updatedDiagnosis = await prisma.diagnosis_requests.update({
      where: { id },
      data: updateData
    });

    return NextResponse.json({
      success: true,
      data: {
        id: updatedDiagnosis.id,
        diagnosisNumber: updatedDiagnosis.diagnosis_number
      },
      message: '診断情報を更新しました'
    });

  } catch (error) {
    console.error('Diagnosis update error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to update diagnosis',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

