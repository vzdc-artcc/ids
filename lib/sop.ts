import airwayData from '@/restrictions/airways.json' with {type: 'json'};
import data from '@/restrictions/sop-data.json' with {type: 'json'};
import {indexSop} from "@/lib/restrictions";
import type {AirwayData, SopData} from "@/types";

// Large, so only load this with a dynamic import. The scripts in restrictions/ make the files, see its README.
export const sop = indexSop(data satisfies SopData, airwayData satisfies AirwayData);
