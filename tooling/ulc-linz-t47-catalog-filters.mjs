/**
 * T47: dependent subcategory and registered-material filters for ULC Linz.
 * Source-only extension of the signed T45/T46 70-table Stage and Production
 * Worker. No SQL, no provider calls, no mutations of existing catalog data.
 */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT46AlphabeticDropdowns,cleanupT46AlphabeticDropdowns,
} from "./ulc-linz-t46-alphabetic-dropdowns.mjs";

export function t47CatalogFilterChoices(vocabulary,kind,categoryKey,categoryLabel){
  const values=vocabulary.filter(option=>option.kind===kind &&
    option.isActive===true &&
    (kind!=="subcategory"||!categoryKey||option.parentKey===categoryKey));
  return values.map(option=>({
    value:option.key,
    label:kind==="subcategory"&&!categoryKey
      ? categoryLabel(option.parentKey)+" · "+option.label
      :option.label,
  })).sort((a,b)=>
    a.label.localeCompare(b.label,"de-AT",{sensitivity:"base",numeric:true})||
    a.value.localeCompare(b.value,"de-AT")
  );
}

export function t47CatalogMatchesOptionFilters(item,subcategoryKey,materialKey,vocabulary){
  if(subcategoryKey){
    const sub=vocabulary.find(option=>option.kind==="subcategory"&&
      option.isActive===true&&option.key===subcategoryKey);
    if(!sub||item.categoryKey!==sub.parentKey||
      String(item.subcategory||"").trim().toLocaleLowerCase("de")!==
      sub.label.trim().toLocaleLowerCase("de"))return false;
  }
  if(materialKey){
    const material=vocabulary.find(option=>option.kind==="material"&&
      option.isActive===true&&option.key===materialKey);
    if(!material||!Array.isArray(item.equipment)||
      !item.equipment.some(value=>
        String(value).trim().toLocaleLowerCase("de")===
        material.label.trim().toLocaleLowerCase("de")))return false;
  }
  return true;
}

const CLIENT=[
  "/* T47_CATALOG_DEPENDENT_FILTERS_V1 */",
  t47CatalogFilterChoices.toString(),
  t47CatalogMatchesOptionFilters.toString(),
  String.raw