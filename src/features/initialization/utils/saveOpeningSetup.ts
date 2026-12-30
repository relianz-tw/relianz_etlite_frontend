import { saveInitializationCompany } from '@/api/initialization';
import { saveOpeningDate } from '@/api/peit';
import { toRocYyyMmDd } from '@/lib/utils';
import type { InitializationState } from '../state/initializationReducer';

/**
 * 把開帳基準日寫進後端，重送會覆寫。日記帳分析前與確認開帳時共用。
 * 後端只能更新已存在的公司列，未滿一年的公司可能還沒有，所以先存公司資料（沒有會新增）。
 * 滿一年的不送公司資料：這條路線沒有郵寄區號與聯絡人欄位，後端必填驗證必然回 400。
 */
export async function saveOpeningSetup({ operatingStatus, orgType, company, openingBalance }: InitializationState): Promise<void> {
  if (operatingStatus !== 'over_one_year') {
    await saveInitializationCompany({
      orgType: orgType ?? '',
      taxId: company.taxId,
      companyName: company.name,
      representative: company.representative,
      address: company.address,
      phone: company.phone,
      taxRegNo: company.taxRegNo,
      zipCode: company.zipCode,
      contactName: company.contactName,
      contactPhone: company.contactPhone,
      contactEmail: company.contactEmail,
    });
  }
  await saveOpeningDate(toRocYyyMmDd(openingBalance.baseDate));
}
