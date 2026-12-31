import type { OfficialSubjectDto } from '@/api/types';

/** 相符程度，數字越小越相符；null 為不相符 */
const MATCH_RANK = { exact: 0, contiguous: 1, skipped: 2, reordered: 3 } as const;
type MatchRank = (typeof MATCH_RANK)[keyof typeof MATCH_RANK];

/** 忽略全形半形、英文大小寫與空白的差異 */
const normalize = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/\s/g, '');

/** 完全相符或連續相符 */
const matchContiguous = (text: string, query: string): MatchRank | null => {
  if (text === query) return MATCH_RANK.exact;
  return text.includes(query) ? MATCH_RANK.contiguous : null;
};

/** query 的字依序出現在 text，中間可以隔著別的字 */
const isSubsequence = (text: string, query: string): boolean => {
  let from = 0;
  return Array.from(query).every(char => {
    const index = text.indexOf(char, from);
    from = index + char.length;
    return index !== -1;
  });
};

/** query 的字 text 全部都有，不管順序；重複的字要有足夠的個數 */
const hasAllChars = (text: string, query: string): boolean => {
  let rest = text;
  return Array.from(query).every(char => {
    const found = rest.includes(char);
    rest = rest.replace(char, '');
    return found;
  });
};

const matchName = (name: string, query: string): MatchRank | null => {
  const contiguous = matchContiguous(name, query);
  if (contiguous !== null) return contiguous;
  // 只有數字、符號時多半是在找代號，不拿去跟名稱裡零散的數字（如「第43條之3」）湊
  if (!/\p{L}/u.test(query)) return null;
  if (isSubsequence(name, query)) return MATCH_RANK.skipped;
  return hasAllChars(name, query) ? MATCH_RANK.reordered : null;
};

/** 代號只比對完全與連續相符：跳號會讓輸入數字時跑出一堆無關科目 */
const matchSubject = (subject: { subjectCode: string; name: string }, query: string): MatchRank | null => {
  const ranks = [matchContiguous(normalize(subject.subjectCode), query), matchName(normalize(subject.name), query)].filter((rank): rank is MatchRank => rank !== null);
  return ranks.length > 0 ? (Math.min(...ranks) as MatchRank) : null;
};

/**
 * 依關鍵字篩選並排序科目：完全相符 → 連續相符 → 跳字相符 → 字序顛倒，同一級維持原本順序。
 * 母科目與底下的子科目算一組，以組內最相符的那個排序；整組照原樣回傳，不拆開也不調整組內順序。
 * parentsOnly 為 true 時只比對母科目（選母科目時用，畫面上看不到子科目）。
 */
export function searchSubjects(subjects: OfficialSubjectDto[], keyword: string, parentsOnly = false): OfficialSubjectDto[] {
  const query = normalize(keyword);
  if (!query) return subjects;
  return subjects
    .flatMap(subject => {
      const ranks = [subject, ...(parentsOnly ? [] : subject.children ?? [])].map(item => matchSubject(item, query)).filter((rank): rank is MatchRank => rank !== null);
      return ranks.length > 0 ? [{ subject, rank: Math.min(...ranks) }] : [];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ subject }) => subject);
}
