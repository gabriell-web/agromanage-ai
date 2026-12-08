import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return the AgroManage AI message', () => {
      expect(appController.getHello()).toBe(
        'AgroManage AI - API funcionando!',
      );
    });
  });

  describe('health', () => {
    it('should return the application status', () => {
      expect(appController.getHealth()).toEqual({
        status: 'ok',
        application: 'AgroManage AI',
      });
    });
  });
});