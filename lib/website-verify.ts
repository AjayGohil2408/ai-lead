export interface WebsiteVerification {
  isLive: boolean;
  statusCode?: number;
  title?: string;
  description?: string;
  error?: string;
  fetchTime: number;
}

export async function verifyWebsite(url: string): Promise<WebsiteVerification> {
  const startTime = Date.now();
  
  try {
    // Normalize URL
    let normalizedUrl = url;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      normalizedUrl = `https://${url}`;
    }

    const response = await fetch(normalizedUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; LeadQualifier/1.0)',
      },
      signal: AbortSignal.timeout(10000), // 10 second timeout
    });

    const fetchTime = Date.now() - startTime;
    const html = await response.text();

    // Extract title
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : undefined;

    // Extract meta description
    const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i);
    const description = descMatch ? descMatch[1].trim() : undefined;

    // Check if website appears abandoned (no recent updates, very old copyright, etc.)
    const currentYear = new Date().getFullYear();
    const hasRecentCopyright = html.includes(currentYear.toString());
    const hasContent = html.length > 1000; // Basic content check

    return {
      isLive: response.ok,
      statusCode: response.status,
      title,
      description,
      fetchTime,
    };
  } catch (error) {
    const fetchTime = Date.now() - startTime;
    return {
      isLive: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      fetchTime,
    };
  }
}
