export const PRESETS = [
    {
        id: "student",
        name: "Student",
        label: "Cheap, light, good for notes & browsing.",
        build: { cpu: "cpu-i5-13420h", gpu: "gpu-igpu", ram: "ram-16", storage: "ssd-512", display: "disp-fhd60"},
    },
    {
        id: "budget-gamer",
        name: "Budget Gamer",
        label: "Balanced gaming setup.",
        build: {cpu: "cpu-i5-13420h", gpu: "gpu-4060", ram: "ram-16", storage: "ssd-512", display: "disp-fhd144"},
    },
    {
        id: "creator",
        name: "Creator",
        label: "Strong CPU and GPU, lots of RAM, sharp display.",
        build: {cpu: "cpu-r7-7840hs", gpu: "gpu-4070", ram: "ram-32", storage: "ssd-1tb", display: "disp-qhd165"},
    },
    {
        id: "flagship",
        name: "Flagship",
        label: "Impeccable.",
        build: {cpu: "cpu-i9-13900hx", gpu: "gpu-4080", ram: "ram-64", storage: "ssd-2tb", display: "disp-4k120"},
    },
];