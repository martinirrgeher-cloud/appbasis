import { describe, expect, it } from "vitest";
import { XlsxReadError, createStoredXlsxZip, readXlsxWorkbook, xlsxUtf8 } from "../src/index";

const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function fixture(withConflictingPrefix=false, extraCellText="", trailing=""):Uint8Array {
  const workbook = `<x:workbook xmlns:x="${ns}" xmlns:r="${rel}"><x:sheets><x:sheet name="Übungen" sheetId="1" r:id="rId1"/></x:sheets></x:workbook>` + trailing;
  const worksheet = `<x:worksheet xmlns:x="${ns}"><x:sheetData>
    <x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="B1" t="inlineStr"><x:is><x:t>Kategorie</x:t></x:is></x:c></x:row>
    <x:row r="2"${withConflictingPrefix ? ' xmlns:x="urn:untrusted"' : ""}><x:c r="A2" t="inlineStr"><x:is><x:t>A-Skip</x:t></x:is></x:c><x:c r="B2" t="s"><x:v>1</x:v></x:c>${extraCellText ? '<x:c r="C2" t="inlineStr"><x:is><x:t>' + extraCellText + '</x:t></x:is></x:c>' : ""}</x:row>
    </x:sheetData></x:worksheet>` + trailing;
  const shared = `<x:sst xmlns:x="${ns}" count="2" uniqueCount="2"><x:si><x:t>Name</x:t></x:si><x:si><x:t>Aufwärmen &amp; Lauf-ABC</x:t></x:si></x:sst>`;
  const relationships = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
  return createStoredXlsxZip([
    {name:"xl/workbook.xml",content:xlsxUtf8(workbook)},
    {name:"xl/_rels/workbook.xml.rels",content:xlsxUtf8(relationships)},
    {name:"xl/sharedStrings.xml",content:xlsxUtf8(shared)},
    {name:"xl/worksheets/sheet1.xml",content:xlsxUtf8(worksheet)},
  ]);
}

describe("valid editor-exported XLSX with prefixed SpreadsheetML",()=>{
  it("parses prefixed workbook, sheet, cells and shared strings",async()=>{
    const data=await readXlsxWorkbook(fixture(),{sheetNames:["Übungen"],decodeDates:false});
    expect(data.get("Übungen")).toEqual([
      {rowNumber:1,cells:["Name","Kategorie"]},
      {rowNumber:2,cells:["A-Skip","Aufwärmen & Lauf-ABC"]},
    ]);
  });
  it("reads valid prefixed SpreadsheetML with trailing comment or processing instruction",async()=>{
    for(const trailing of ["<!-- editor -->","<?editor saved?>"]){
      const data=await readXlsxWorkbook(fixture(false,"",trailing),{sheetNames:["Übungen"]});
      expect(data.get("Übungen")?.[1]?.cells[0]).toBe("A-Skip");
    }
  });
  it("does not mistake ordinary cell text containing xmlns: for a namespace binding",async()=>{
    const text='xmlns:x="urn:example"';
    const data=await readXlsxWorkbook(fixture(false,text),{sheetNames:["Übungen"]});
    expect(data.get("Übungen")?.[1]?.cells[2]).toBe(text);
  });
  it("fails closed if the normalized element prefix is rebound to a different namespace",async()=>{
    await expect(readXlsxWorkbook(fixture(true))).rejects.toBeInstanceOf(XlsxReadError);
    await expect(readXlsxWorkbook(fixture(true))).rejects.toThrow(/XML-Namensräume/);
  });
});
