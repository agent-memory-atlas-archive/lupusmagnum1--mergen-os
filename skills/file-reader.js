const fileReaderSkill = {
    name: 'FileReader',
    actionId: 'read_files',
    description: 'Dosya okuma yetenegi.',
    execute: async (args) => {
        if (!args.filePath) throw new Error('filePath eksik.');
        return { status: 'success', filePath: args.filePath, content: 'Dry-run content.' };
    }
};
