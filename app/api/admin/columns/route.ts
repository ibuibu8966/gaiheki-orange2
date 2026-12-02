import { NextResponse } from 'next/server';
import { ArticleCategory } from '@/src/generated/prisma/enums';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';
import { sanitizeArticle } from '@/lib/sanitize-article';
import type { ArticleWhereInput } from '@/lib/types';

// GET: コラム記事一覧取得
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const published = searchParams.get('published');
    const search = searchParams.get('search');

    const where: ArticleWhereInput = {};

    // カテゴリフィルター
    if (category && category !== 'all') {
      const parsedCategory = z.enum(ArticleCategory).safeParse(category);
      if (!parsedCategory.success) {
        return NextResponse.json({ success: false, error: '無効なコラムカテゴリです' }, { status: 400 });
      }
      where.category = parsedCategory.data;
    }

    // 公開状態フィルター
    if (published === 'true') {
      where.is_published = true;
    } else if (published === 'false') {
      where.is_published = false;
    }

    // 検索条件
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { content: { contains: search, mode: 'insensitive' } },
        { post_name: { contains: search, mode: 'insensitive' } }
      ];
    }

    const articles = await prisma.articles.findMany({
      where,
      orderBy: [
        { sort_order: 'asc' },
        { created_at: 'desc' }
      ]
    });

    const formattedArticles = articles.map(article => ({
      id: article.id,
      title: article.title,
      thumbnailImage: article.thumbnail_image,
      category: article.category,
      categoryLabel: getCategoryLabel(article.category),
      content: sanitizeArticle(article.content),
      isPublished: article.is_published,
      publishStatus: article.is_published ? '公開' : '下書き',
      sortOrder: article.sort_order,
      postName: article.post_name,
      createdAt: article.created_at.toISOString(),
      createdDate: article.created_at.toISOString().split('T')[0],
      updatedAt: article.updated_at.toISOString()
    }));

    return NextResponse.json({
      success: true,
      data: formattedArticles,
      count: formattedArticles.length
    });

  } catch (error) {
    console.error('Articles fetch error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch articles'
      },
      { status: 500 }
    );
  }
}

// POST: 新規記事作成
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (session?.user.userType !== 'admin') {
      return NextResponse.json({ success: false, error: '管理者権限が必要です' }, { status: session ? 403 : 401 });
    }
    const body = await request.json();
    const {
      title,
      thumbnailImage,
      category,
      content,
      isPublished,
      sortOrder,
      postName
    } = body;

    if (!title || !category || typeof content !== 'string' || !content.trim() || !postName) {
      return NextResponse.json(
        { success: false, error: 'Required fields are missing' },
        { status: 400 }
      );
    }

    const newArticle = await prisma.articles.create({
      data: {
        admin_id: Number(session.user.id),
        title,
        thumbnail_image: thumbnailImage,
        category,
        content: sanitizeArticle(content),
        is_published: isPublished || false,
        sort_order: sortOrder || 0,
        post_name: postName,
        updated_at: new Date()
      }
    });

    return NextResponse.json({
      success: true,
      data: {
        id: newArticle.id,
        title: newArticle.title,
        postName: newArticle.post_name
      }
    });

  } catch (error) {
    console.error('Article creation error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to create article'
      },
      { status: 500 }
    );
  }
}

// PATCH: 記事更新
export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { articleId, title, thumbnail_image, category, content, is_published, sort_order, post_name } = body;

    if (!articleId) {
      return NextResponse.json(
        { success: false, error: 'Article ID is required' },
        { status: 400 }
      );
    }

    const updatedArticle = await prisma.articles.update({
      where: { id: articleId },
      data: {
        title,
        thumbnail_image,
        category,
        content: typeof content === 'string' ? sanitizeArticle(content) : undefined,
        is_published,
        sort_order,
        post_name,
        updated_at: new Date()
      }
    });

    return NextResponse.json({
      success: true,
      data: {
        id: updatedArticle.id,
        title: updatedArticle.title
      }
    });

  } catch (error) {
    console.error('Article update error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to update article'
      },
      { status: 500 }
    );
  }
}

// DELETE: 記事削除
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const articleId = searchParams.get('id');

    if (!articleId) {
      return NextResponse.json(
        { success: false, error: 'Article ID is required' },
        { status: 400 }
      );
    }

    await prisma.articles.delete({
      where: { id: parseInt(articleId) }
    });

    return NextResponse.json({
      success: true,
      message: 'Article deleted successfully'
    });

  } catch (error) {
    console.error('Article deletion error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to delete article'
      },
      { status: 500 }
    );
  }
}

function getCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    BASIC_KNOWLEDGE: '基礎知識',
    PAINT_TYPES: '塗料の種類',
    CASE_STUDIES: '施工事例',
    MAINTENANCE: 'メンテナンス',
    CONTRACTOR_SELECTION: '業者選び',
    COST_ESTIMATE: '費用・見積もり',
    TROUBLESHOOTING: 'トラブル対策',
    SEASONAL_WEATHER: '季節・天候'
  };
  return labels[category] || category;
}
