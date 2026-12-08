import {describe,it,expect} from "vitest";
import type {ExerciseCatalogRepository,ExerciseCatalogItem}
  from "@appbasis/exercise-catalog";
import {StandardModuleUlcExerciseCatalogRepository}
  from "../worker/exercise-catalog-runtime";
import {assertUlcExerciseItemVocabulary,type UlcExerciseOption}
  from "../worker/exercise-catalog-options";
import type {CreateUlcExerciseCatalogItemInput}
  from "../worker/exercise-catalog-domain";

const old:ExerciseCatalogItem={
  id:"old-strength",organizationId:"org-1",name:"Historische Kraftübung",
  categoryKey:"strength",subcategory:null,difficultyKey:null,goal:null,
  description:null,coachingCues:null,commonMistakes:null,
  equipment:[],videoUrl:null,videoUrls:[],audienceIds:[],
  similarExerciseIds:[],isActive:true,
  parameters:[{
    key:"x_weight",label:"Last",unit:"kg",inputType:"number",
    defaultValue:"110",minValue:null,maxValue:null,stepValue:null,
    isRequired:false,sortOrder:10,
  }],
};
const options:UlcExerciseOption[]=[
  {kind:"category",key:"strength",label:"Kraft",parentKey:null,unit:"",
    inputType:null,sortOrder:10,revision:2,isActive:false},
  {kind:"category",key:"endurance",label:"Ausdauer",parentKey:null,unit:"",
    inputType:null,sortOrder:20,revision:1,isActive:true},
  {kind:"parameter",key:"x_weight",label:"Last",parentKey:null,unit:"kg",
    inputType:"number",sortOrder:10,revision:3,isActive:false},
];
const fresh={
  name:"Neue Ausdauerübung",categoryKey:"endurance",
  subcategory:null,equipment:[],parameters:[],
  isActive:true,
} as CreateUlcExerciseCatalogItemInput;
const archived={...fresh,name:"Nicht mehr verwendbar",categoryKey:"strength",
  parameters:[{
    key:"x_weight",label:"Last",unit:"kg",inputType:"number",
    defaultValue:"110",minValue:null,maxValue:null,stepValue:null,
    isRequired:false,sortOrder:10,
  }],
} as CreateUlcExerciseCatalogItemInput;

describe("T54 standard-module existing inactive options and duplicate detection",()=>{
 it("normalizes historical inactive comparison exercises without blocking fresh active exercise",async()=>{
  let reads=0;
  const standard={
    async listItems(org:string){
      expect(org).toBe("org-1");
      reads+=1;return [old];
    },
  } as unknown as ExerciseCatalogRepository;
  const vocabulary={
    async list(org:string){
      expect(org).toBe("org-1");
      return options;
    },
  };
  const runtime=new StandardModuleUlcExerciseCatalogRepository(
    standard,vocabulary);
  // This is the real standard-module duplicate finder. Prior T54 filtered
  // inactive options and threw while normalizing OLD stored comparisons.
  const result=await runtime.findDuplicateCandidates("org-1",fresh);
  expect(Array.isArray(result)).toBe(true);
  expect(reads).toBe(1);
 });
 it("keeps all NEW inactive associations rejected by independent write guard",()=>{
  expect(()=>assertUlcExerciseItemVocabulary(fresh,options)).not.toThrow();
  expect(()=>assertUlcExerciseItemVocabulary(archived,options)).toThrow();
  expect(()=>assertUlcExerciseItemVocabulary(archived,options,archived)).not.toThrow();
 });
});
