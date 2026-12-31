import { DEFAULT_HEADERS } from './excel'
import { emptyNode, type OrgFile, type OrgNode } from './types'

/** Made-up people, in the shape of the reference chart. */
export function sampleFile(): OrgFile {
  const p = (id: string, supervisorId: string, name: string, department: string, title: string, username: string, startDate: string) =>
    emptyNode({ id, supervisorId, name, department, title, username, startDate, service: department })
  const g = (id: string, supervisorId: string, name: string) => emptyNode({ kind: 'group', id, supervisorId, name })
  const nodes: OrgNode[] = [
    p('E01', '', 'Lê Minh An', 'Khối Kỹ thuật', 'Director, Engineering', 'an.le', '2012-12-03'),
    p('E02', 'E01', 'Trần Quốc Bảo', 'Division 1', 'Division Manager, Division 1', 'bao.tran', '2014-03-17'),
    p('E03', 'E02', 'Phạm Thu Chi', 'Product Development', 'Service Manager, Product Development', 'chi.pham', '2016-03-08'),
    p('E04', 'E02', 'Đỗ Hải Đăng', 'Data Analysis & Visualization', 'Team Lead, Data Analysis & Visualization', 'dang.do', '2022-10-17'),
    p('E05', 'E02', 'Vũ Ngọc Giang', 'Structural Engineering & CAD', 'Service Manager, Structural Engineering & CAD', 'giang.vu', '2016-07-04'),
    p('E06', 'E03', 'Nguyễn Khánh Hà', 'Product Management', 'Team Lead, Product Management', 'ha.nguyen', '2018-01-02'),
    p('E07', 'E03', 'Hoàng Gia Huy', 'FEA', 'Team Lead, FEA', 'huy.hoang', '2018-11-19'),
    p('E08', 'E05', 'Bùi Lan Khuê', 'Structural Engineering', 'Team Lead, Structural Engineering', 'khue.bui', '2012-04-09'),
    p('E09', 'E05', 'Đặng Tuấn Kiệt', 'CAD', 'Team Lead, CAD', 'kiet.dang', '2015-06-22'),
    g('G01', 'E07', 'Mô phỏng'),
    g('G02', 'E07', 'Thử nghiệm'),
    p('E10', 'G01', 'Lý Mai Linh', 'FEA', 'Senior FEA Engineer', 'linh.ly', '2021-05-17'),
    p('E11', 'G01', 'Ngô Đức Long', 'FEA', 'FEA Engineer', 'long.ngo', '2023-02-01'),
    p('E12', 'G02', 'Trịnh Như Quỳnh', 'FEA', 'Lab Engineer', 'quynh.trinh', '2024-03-25'),
    p('E13', 'G02', 'Phan Nhật Minh', 'FEA', 'Lab Engineer', 'minh.phan', '2024-07-08'),
  ]
  return { fileName: 'du-lieu-mau.xlsx', sheetName: 'Orgchart', headers: DEFAULT_HEADERS, nodes }
}
