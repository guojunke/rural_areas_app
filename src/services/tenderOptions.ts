import { DB_DATA, alive } from '../constant/rural_areas-data'

export type TenderOption = {
  id: number
  name: string
}

export function getTenderOptions(): TenderOption[] {
  return alive(DB_DATA.tender)
    .filter((row) => row.is_deleted !== 1)
    .map((row) => ({ id: row.id, name: row.tender_name }))
}
