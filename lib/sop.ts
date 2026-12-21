import data from '@/restrictions/sop-data.json' with {type: 'json'};
import {indexSop} from "@/lib/restrictions";
import type {SopData} from "@/types";

// Large, so only load this with a dynamic import. restrictions/sop_extract.py makes the file, see the README there.
export const sop = indexSop(data satisfies SopData);
