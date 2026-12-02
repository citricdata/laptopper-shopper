// hand entered values. approximate for the sim. NOT LIVE DATA
// tier: 1 to 5, entry to flagship? tdp/watts rough peak power draw
// gpuDemand: GPU tier display needs to run well at its resolution.

//places to get benchmark info from:
//https://www.notebookcheck.net/Benchmarks-Tech.123.0.html

// for now I'll use random data i found, eventually we can use an actual website/benchmark to populate with real data.

export const PARTS = {
    cpu: [
        {id: "cpu-i3-1315u",  name: "Intel Core i3-1315U", tier: 1, tdp: 15, price: 150},
        {id: "cpu-i5-13420h", name: "Intel Core i5-13420H", tier: 2, tdp: 45, price: 250},
        {id: "cpu-r7-7840hs", name: "AMD Ryzen 7 7840HS", tier: 4, tdp: 54, price: 380},
        {id: "cpu-i9-13900hx", name: "Intel Core i9-13900HX", tier: 5, tdp: 110, price: 590},
    ],

    gpu: [
        {id: "gpu-igpu", name: "Integrated Graphics", tier: 1, tdp: 0, price: 0},
        {id: "gpu-4050", name: "RTX 4050 Laptop", tier: 2, tdp: 85, price: 230},
        {id: "gpu-4060", name: "RTX 4060 Laptop", tier: 3, tdp: 100, price: 330},
        {id: "gpu-4070", name: "RTX 4070 Laptop", tier: 4, tdp: 125, price: 500},
        {id: "gpu-4080", name: "RTX 4080 Laptop", tier: 5, tdp: 150, price: 850},
    ],

    ram: [
        {id: "ram-8", name: "8GB DDR5", gb: 8, price: 25},
        {id: "ram-16", name: "16GB DDR5", gb: 16, price: 50},
        {id: "ram-32", name: "32GB DDR5", gb: 32, price: 100},
        {id: "ram-64", name: "64GB DDR5", gb: 64, price: 200},
    ],

    storage: [
        {id: "ssd-256", name: "256 GB NVMe SSD", gb: 256, price: 25},
        {id: "ssd-512", name: "512 GB NVMe SSD", gb: 512, price: 50},
        {id: "ssd-1tb", name: "1 TB NVMe SSD", gb: 1000, price: 100},
        {id: "ssd-2tb", name: "2 TB NVMe SSD", gb: 2000, price: 200},
    ],

    display: [
        {id: "disp-fhd60", name: '15.6" 1080p 60Hz', hz: 60, gpuDemand: 1, watts: 6, price: 70},
        {id: "disp-fhd144", name: '15.6" 1080p 144Hz', hz: 144, gpuDemand: 2, watts: 8, price: 110},
        {id: "disp:qhd165", name: '16" 1440p 165Hz', hz: 165, gpuDemand: 4, watts: 11, price: 190},
        {id: "disp-4k120", name: '16" 4K 120Hz OLED', hz: 120, gpuDemand: 5, watts: 15, price: 320},
    ],

};

// able to look up a part by category, id, whatever
export function getPart(type, id) {
    return PARTS[type].find((part) => part.id === id);
}