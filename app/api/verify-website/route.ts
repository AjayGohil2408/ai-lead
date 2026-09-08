import { NextRequest, NextResponse } from "next/server";
import { verifyWebsite } from "@/lib/website-verify";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url } = body;

    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "URL is required" }, { status: 400 });
    }

    const verification = await verifyWebsite(url);

    // Additional HTTPS check
    let normalizedUrl = url;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      normalizedUrl = `https://${url}`;
    }

    const isHttps = normalizedUrl.startsWith('https://');

    return NextResponse.json({
      isLive: verification.isLive,
      statusCode: verification.statusCode,
      title: verification.title,
      description: verification.description,
      isHttps,
      error: verification.error,
      fetchTime: verification.fetchTime,
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to verify website", details: String(error) },
      { status: 500 }
    );
  }
}
