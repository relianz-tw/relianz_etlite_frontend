import { emptyGroup } from './calc';
import type { CompanyInfo, DistributionRecord } from './types';

/** 示範用公司資料。日後由後端提供（董監事、股東、母公司來自開帳／公司資料，員工來自薪資員工名單） */
export const MOCK_COMPANY: CompanyInfo = {
  name: '友信創新股份有限公司',
  earningsYearRoc: 113,
  earnings: 8_600_000,
  directors: [
    { id: 'd1', name: '王大明', note: '董事長', sharePercent: 40 },
    { id: 'd2', name: '李小華', note: '董事', sharePercent: 35 },
    { id: 'd3', name: '陳志強', note: '董事', sharePercent: 25 },
  ],
  supervisors: [
    { id: 's1', name: '趙美惠', note: '監察人' },
    { id: 's2', name: '周家豪', note: '監察人' },
  ],
  shareholders: [
    { id: 'h1', name: '張志遠', note: '股東', sharePercent: 6 },
    { id: 'h2', name: '劉佳蓉', note: '股東', sharePercent: 4 },
  ],
  parent: { id: 'p1', name: '友信控股股份有限公司', note: '統編 12345678' },
  employees: [
    { id: 'e1', name: '林美玲', note: '薪資員工名單' },
    { id: 'e2', name: '黃建宏', note: '薪資員工名單' },
    { id: 'e3', name: '吳雅婷', note: '薪資員工名單' },
  ],
};

export function createEmptyRecord(): DistributionRecord {
  return {
    mode: null,
    retainAgreed: false,
    groups: {
      directors: emptyGroup(),
      supervisors: { ...emptyGroup(), split: 'manual' },
      shareholders: emptyGroup(),
      parent: { ...emptyGroup(), split: 'manual' },
      employees: { ...emptyGroup(), split: 'manual' },
    },
    signatures: {},
    signaturesVoided: false,
    status: 'draft',
  };
}
