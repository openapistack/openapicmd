import * as path from 'path';
import * as ts from 'typescript';
import { generateTypesForDocument } from './typegen';
import { parseDefinition } from '../common/definition';

const examplePetAPIYAML = path.join(__dirname, '..', '..', '__tests__', 'resources', 'example-pet-api.openapi.yml');

// type checks source code under strict mode and returns any errors
const typeCheck = (source: string): string[] => {
  const fileName = path.join(__dirname, '__typecheck__.ts');
  const options: ts.CompilerOptions = { strict: true, noEmit: true, skipLibCheck: true, types: ['node'] };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists } = host;
  host.fileExists = (name) => name === fileName || fileExists(name);
  host.getSourceFile = (name, languageVersion, ...args) =>
    name === fileName
      ? ts.createSourceFile(name, source, languageVersion)
      : getSourceFile(name, languageVersion, ...args);

  return ts
    .getPreEmitDiagnostics(ts.createProgram([fileName], options, host))
    .map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'));
};

describe('generateTypesForDocument', () => {
  let clientImports: string;
  let schemaTypes: string;
  let clientOperationTypes: string;
  let aliases: string;
  let backendTypes: string;

  beforeAll(async () => {
    const document = await parseDefinition({ definition: examplePetAPIYAML });
    const types = await generateTypesForDocument(document, {
      transformOperationName: (operationId: string) => operationId,
      disableOptionalPathParameters: true,
    });
    clientImports = types.clientImports;
    schemaTypes = types.schemaTypes;
    clientOperationTypes = types.clientOperationTypes;
    aliases = types.rootLevelAliases;
    backendTypes = [types.backendImports, types.schemaTypes, types.backendOperationTypes].join('\n');
  });

  describe('schema types', () => {
    it('should generate namespaces from valid v3 specification', async () => {
      expect(schemaTypes).toMatch('namespace Components')
      expect(schemaTypes).toMatch('namespace Schemas')
      expect(schemaTypes).toMatch('namespace Paths')
    });
  });

  describe('client imports', () => {
    it('should generate client imports for openapi-client-axios', () => {
      expect(clientImports).toMatch("from 'openapi-client-axios'");
      expect(clientImports).toMatch('OperationResponse,');
    });
  });

  describe('client operation types', () => {
    test('exports methods named after the operationId', async () => {
      expect(clientOperationTypes).toMatch('export interface OperationMethods');
      expect(clientOperationTypes).toMatch('getPets');
      expect(clientOperationTypes).toMatch('createPet');
      expect(clientOperationTypes).toMatch('getPetById');
      expect(clientOperationTypes).toMatch('replacePetById');
      expect(clientOperationTypes).toMatch('updatePetById');
      expect(clientOperationTypes).toMatch('deletePetById');
      expect(clientOperationTypes).toMatch('getOwnerByPetId');
      expect(clientOperationTypes).toMatch('getPetOwner');
      expect(clientOperationTypes).toMatch('getPetsMeta');
      expect(clientOperationTypes).toMatch('getPetsRelative');
    });

    test('types parameters', () => {
      expect(clientOperationTypes).toMatch(`parameters: Parameters<Paths.GetPetById.PathParameters>`);
      expect(clientOperationTypes).toMatch(`parameters: Parameters<Paths.ReplacePetById.PathParameters>`);
      expect(clientOperationTypes).toMatch(`parameters: Parameters<Paths.UpdatePetById.PathParameters>`);
      expect(clientOperationTypes).toMatch(`parameters: Parameters<Paths.DeletePetById.PathParameters>`);
      expect(clientOperationTypes).toMatch(`parameters: Parameters<Paths.GetOwnerByPetId.PathParameters>`);
      expect(clientOperationTypes).toMatch(`parameters: Parameters<Paths.GetPetOwner.PathParameters>`);
    });

    test('types responses', () => {
      expect(clientOperationTypes).toMatch(`OperationResponse<Paths.GetPets.Responses.$200 | Paths.GetPets.Responses.Default>`);
      expect(clientOperationTypes).toMatch('OperationResponse<Paths.CreatePet.Responses.$201>');
      expect(clientOperationTypes).toMatch('OperationResponse<Paths.GetPetById.Responses.$200>');
      expect(clientOperationTypes).toMatch('OperationResponse<Paths.ReplacePetById.Responses.$200>');
      expect(clientOperationTypes).toMatch('OperationResponse<Paths.UpdatePetById.Responses.$200>');
      expect(clientOperationTypes).toMatch('OperationResponse<Paths.DeletePetById.Responses.$200>');
      expect(clientOperationTypes).toMatch('OperationResponse<Paths.GetPetOwner.Responses.$200>');
      expect(clientOperationTypes).toMatch('OperationResponse<Paths.GetPetsMeta.Responses.$200>');
      expect(clientOperationTypes).toMatch('OperationResponse<Paths.GetPetsRelative.Responses.$200>');
    });

    test('exports PathsDictionary', async () => {
      expect(clientOperationTypes).toMatch('export interface PathsDictionary');
      expect(clientOperationTypes).toMatch(`['/pets']`);
      expect(clientOperationTypes).toMatch(`['/pets/{id}']`);
      expect(clientOperationTypes).toMatch(`['/pets/{id}/owner']`);
      expect(clientOperationTypes).toMatch(`['/pets/{petId}/owner/{ownerId}']`);
      expect(clientOperationTypes).toMatch(`['/pets/meta']`);
      expect(clientOperationTypes).toMatch(`['/pets/relative']`);
    });

    test('exports a Client', async () => {
      expect(clientOperationTypes).toMatch('export type Client =');
    });
  });

  describe('backend operation handler types', () => {
    const checkHandler = (handler: string) =>
      typeCheck(
        [
          backendTypes,
          'interface Req { url: string }',
          'interface Res { json(body: any): Res }',
          `export const handler: ${handler};`,
        ].join('\n'),
      );

    test('OperationHandler accepts handlers with annotated handler args', () => {
      expect(
        checkHandler(`OperationHandler<'getPetById'> = async (c, req: Req, res: Res) => res.json(c.request.params.id)`),
      ).toEqual([]);
    });

    test('OperationHandler infers handler args from HandlerArgs', () => {
      expect(
        checkHandler(`OperationHandler<'getPetById', [Req, Res]> = async (c, req, res) => res.json(req.url)`),
      ).toEqual([]);
    });

    test('OperationHandler rejects handler args conflicting with HandlerArgs', () => {
      expect(
        checkHandler(`OperationHandler<'getPetById', [Req, Res]> = async (c, req: Res) => req.json({})`),
      ).toEqual([expect.stringContaining('is not assignable to type')]);
    });
  });

  describe('root level aliases', () => {
    test('exports type aliases for components defined in spec', async () => {
      expect(aliases).toMatch('export type PetId = Components.Schemas.PetId;');
      expect(aliases).toMatch('export type PetPayload = Components.Schemas.PetPayload;');
      expect(aliases).toMatch('export type QueryLimit = Components.Schemas.QueryLimit;');
      expect(aliases).toMatch('export type QueryOffset = Components.Schemas.QueryOffset;');
    });

    test('sanitizes schema names containing dots', async () => {
      expect(aliases).toMatch('export type QueryOptions_Limit = Components.Schemas.QueryOptionsLimit;');
      expect(aliases).not.toMatch('export type QueryOptions.Limit');
    });
  });

});
