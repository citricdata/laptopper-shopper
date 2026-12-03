// purpose is simply to just return the price

// get part info from data
import { getPart } from "./data.js";

// returns number, no global state
export function calculatePrice(build) {
    return Object.entries(build).reduce((total, [type, id]) => {
        return total + getPart(type, id).price;
    }, 
    0);
}