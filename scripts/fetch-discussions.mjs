// GitHub Discussions → data/posts.json
//
// 왜 빌드 때 미리 받아 두나:
//   GitHub GraphQL API는 공개 레포라도 토큰이 있어야 읽을 수 있다. 브라우저에 토큰을 넣을 수는 없으므로
//   GitHub Actions(GITHUB_TOKEN)가 배포할 때마다 목록을 JSON으로 구워서 정적 파일로 함께 올린다.
//   새 글/댓글이 생기면 discussion 이벤트로 워크플로가 다시 돌아 1~2분 안에 반영된다.
//
// 사용: GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo node scripts/fetch-discussions.mjs
import { writeFile } from "node:fs/promises";

const token = process.env.GITHUB_TOKEN;
const [owner, name] = (process.env.GITHUB_REPOSITORY || "").split("/");
const MAX = 2000; // 정적 JSON 하나에 담을 상한. 넘으면 목록 페이지를 나누는 구조로 바꿔야 한다.

if (!token || !owner || !name) {
  console.error("GITHUB_TOKEN, GITHUB_REPOSITORY(owner/repo) 환경변수가 필요합니다.");
  process.exit(1);
}

const QUERY = `
query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    discussions(first: 100, after: $after, orderBy: { field: CREATED_AT, direction: DESC }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title url createdAt updatedAt upvoteCount
        bodyHTML bodyText
        author { login avatarUrl(size: 40) }
        category { slug name }
        comments { totalCount }
      }
    }
  }
}`;

async function gql(variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables })
  });
  const j = await res.json();
  if (!res.ok || j.errors) throw new Error(JSON.stringify(j.errors || j));
  return j.data.repository.discussions;
}

// 본문 첫 이미지를 메인 헤드라인 썸네일로 쓴다.
function firstImage(html) {
  const m = /<img[^>]+src="(https:[^"]+)"/i.exec(html || "");
  return m ? m[1].replace(/&amp;/g, "&") : "";
}

function excerpt(text) {
  const t = (text || "").replace(/\s+/g, " ").trim();
  return t.length > 140 ? t.slice(0, 140) + "…" : t;
}

const posts = [];
let after = null;
do {
  const d = await gql({ owner, name, after });
  for (const n of d.nodes) {
    posts.push({
      no: n.number,
      title: n.title,
      category: n.category.slug,
      author: n.author ? n.author.login : "(탈퇴한 사용자)",
      avatar: n.author ? n.author.avatarUrl : "",
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
      upvotes: n.upvoteCount,
      comments: n.comments.totalCount,
      url: n.url,
      excerpt: excerpt(n.bodyText),
      // 검색용 본문 텍스트. 너무 길면 JSON이 커지므로 자른다.
      text: (n.bodyText || "").slice(0, 2000),
      thumbnail: firstImage(n.bodyHTML),
      // GitHub가 렌더링·정화(sanitize)한 HTML이라 그대로 넣어도 된다.
      bodyHTML: n.bodyHTML
    });
  }
  after = d.pageInfo.hasNextPage ? d.pageInfo.endCursor : null;
} while (after && posts.length < MAX);

await writeFile("data/posts.json", JSON.stringify({ generatedAt: new Date().toISOString(), posts }));
console.log(`posts.json: ${posts.length}건`);
