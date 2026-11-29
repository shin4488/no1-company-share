<template>
  <!-- ダイアログ閉じるごとに入力ボックスのrulesをリセットしたいためv-ifでコンポーネントを再構築している -->
  <v-dialog v-if="isOpenDialog" v-model="isOpenDialog" scrollable persistent>
    <v-card>
      <v-toolbar color="primary">
        <v-toolbar-title>No.1企業投稿</v-toolbar-title>
        <v-toolbar-items>
          <v-btn icon class="mr-2" @click="onClickedCloseButton">
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-toolbar-items>
      </v-toolbar>

      <v-card-text>
        <v-row density="compact">
          <v-col>
            <!-- Vuetify 3以降は項目のdisabledを読まず、item-propsで渡した値だけを選択肢に反映する -->
            <v-autocomplete
              v-model="companyNumber"
              :items="selectableCompanies"
              item-title="text"
              item-value="value"
              :item-props="companyItemProps"
              :disabled="isEditMode"
              clearable
              :loading="isAutocompleteLoadingShown"
              append-icon="mdi-magnify"
              :rules="[requiredRule]"
              @click:clear="onClickedAutocompleteClear"
              @update:model-value="onClickedCompany"
              @update:search="onChangedSearchedCompanyText"
            >
              <template #label>
                <span class="required"><strong>* </strong></span
                >会社名</template
              >
            </v-autocomplete>
          </v-col>
        </v-row>

        <v-row
          v-for="(item, index) in postDetails"
          :key="index"
          class="align-center"
          density="compact"
        >
          <v-col cols="2" sm="1">
            <v-icon
              :disabled="disabledToDeleteDetail"
              color="error"
              title="No.1の内容を削除"
              @click="onClickedNo1ContentDeleteButton(index)"
            >
              mdi-delete
            </v-icon>
          </v-col>
          <v-col cols="10" sm="7">
            <v-text-field
              v-model="item.no1Content"
              :rules="[requiredRule]"
              clearable
            >
              <template #label>
                <span class="required"><strong>* </strong></span
                >No.1の内容</template
              >
            </v-text-field>
          </v-col>
          <v-col cols="10" offset="2" sm="4" offset-sm="0">
            <v-select
              v-model="item.no1Division"
              :items="no1Divisions"
              item-title="text"
              item-value="value"
              :rules="[requiredRule]"
            ></v-select>
          </v-col>
        </v-row>
        <v-row class="align-start" density="compact">
          <v-col cols="2" offset="2" sm="1" offset-sm="1">
            <v-icon
              title="No.1の内容を追加"
              color="primary"
              @click="onClickedNo1ContentAddButton"
            >
              mdi-plus
            </v-icon>
          </v-col>
        </v-row>

        <v-row density="compact">
          <v-col cols="12" sm="8">
            <v-text-field
              v-model="companyHomepageUrl"
              :label="companyHomePageUrlInputLabelComputed"
              :readonly="isCompanyHomepageUrlRegistered"
              :clearable="!isCompanyHomepageUrlRegistered"
              :hint="companyHomepageUrlHint"
              :persistent-hint="isCompanyHomepageUrlRegistered"
              @focus="$event.target.select()"
              @blur="onBluredCompanyHomePageUrl"
            ></v-text-field>
          </v-col>
          <v-col class="d-flex align-start justify-center" cols="12" sm="4">
            <div>
              <Spinner :show="isImageLoadingShown" />
            </div>
            <div
              v-if="!isImageLoadingShown && hasImageAlternativeMessageComputed"
              v-text="imageAlternativeMessage"
            />
            <v-img
              v-if="
                !(isImageLoadingShown || hasImageAlternativeMessageComputed)
              "
              height="100"
              :title="companyName"
              :alt="companyName"
              :src="companyImageUrl"
            />
          </v-col>
        </v-row>

        <v-row density="compact">
          <v-col>
            <v-textarea
              v-model="remarks"
              label="詳細"
              hint="投稿内容の説明や出典など"
              persistent-hint
              rows="2"
              auto-grow
            ></v-textarea>
          </v-col>
        </v-row>
      </v-card-text>

      <v-card-actions class="justify-end">
        <v-btn
          :disabled="disabledConfirmButton"
          color="primary"
          @click="onClickedConfirmButton"
          >確定</v-btn
        >
        <v-btn @click="onClickedCloseButton">閉じる</v-btn>
      </v-card-actions>
    </v-card>

    <ConfirmDialog ref="confirmDialog" />
  </v-dialog>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import { SelectItem } from '@f/definition/common/selectItem';
import { AjaxHelper } from '@f/common/ajax/ajaxHelper';
import { StringUtil } from '@c/util/stringUtil';
import { ArrayUtil } from '@c/util/arrayUtil';
import {
  SelectItemAutoComplete,
  SharedPostDialogData,
} from '@f/definition/components/sharedPostDialog/data';
import { SharedPostDialogParameter } from '@f/definition/components/sharedPostDialog/parameter';
import { SharedPostDialogResult } from '@f/definition/components/sharedPostDialog/result';
import { OpenGraphGetRequest } from '@f/definition/components/sharedPostDialog/apiSpec/openGraphGetRequest';
import { OpenGraphGetResponse } from '@f/definition/components/sharedPostDialog/apiSpec/openGraphGetResponse';
import { CompanyGetResponse } from '@f/definition/components/sharedPostDialog/apiSpec/companyGetResponse';
import ConfirmDialog from '@f/components/ConfirmDialog.vue';
import { SharedPostPostRequest } from '@f/definition/components/sharedPostDialog/apiSpec/sharedPostPostRequest';
import {
  SharedPostPostResponse,
  SharedPostPostResponseItem,
} from '@f/definition/components/sharedPostDialog/apiSpec/sharedPostPostResponse';
import { SharedPostPutRequest } from '@f/definition/components/sharedPostDialog/apiSpec/sharedPostPutRequest';
import {
  SharedPostPutResponse,
  SharedPostPutResponseItem,
} from '@f/definition/components/sharedPostDialog/apiSpec/sharedPostPutResponse';

export default defineComponent({
  name: 'SharedPostDialog',
  props: {
    no1Divisions: {
      type: Array as PropType<SelectItem[]>,
      default: () => [
        {
          text: '',
          value: '',
        },
      ],
      required: true,
    },
  },
  data(): SharedPostDialogData & {
    resolveDialog: ((result: SharedPostDialogResult | void) => void) | null;
  } {
    return {
      isOpenDialog: false,
      selectableCompanies: [],
      isAutocompleteLoadingShown: false,
      imageAlternativeMessage: '',
      isImageLoadingShown: false,
      isCompanyHomepageUrlRegistered: false,
      companyHomepageShownCount: 0,
      resolveDialog: null,

      // 投稿関連
      postId: '',
      companyNumber: '',
      companyName: '',
      companyHomepageUrl: '',
      companyImageUrl: '',
      remarks: '',
      updatedAt: '',
      postDetails: [
        {
          postDetailId: 0,
          no1Content: '',
          no1Division: '',
        },
      ],
    };
  },
  computed: {
    requiredRule() {
      return (value: string) =>
        StringUtil.isNotEmpty(value) || '必須項目です。';
    },
    /**
     * 新規投稿の作成中ではなく、既存投稿の編集中である
     */
    isEditMode(): boolean {
      return StringUtil.isNotEmpty(this.postId);
    },
    disabledToDeleteDetail(): boolean {
      // 詳細1つのみの場合は消去できないようにする
      const hasNoOrOneDetail = this.postDetails.length <= 1;
      return hasNoOrOneDetail;
    },
    disabledConfirmButton(): boolean {
      return (
        StringUtil.isEmpty(this.companyNumber) ||
        this.postDetails.every(
          (x) =>
            StringUtil.isEmpty(x.no1Content) ||
            StringUtil.isEmpty(x.no1Division),
        ) ||
        // 画像データ取得できるように、画像ローディング中は確定できない
        this.isImageLoadingShown
      );
    },
    companyHomePageUrlInputLabelComputed: (): string => '会社ホームページURL',
    companyHomepageUrlHint(): string {
      return this.isCompanyHomepageUrlRegistered
        ? '登録済みのURLは変更できません。'
        : '';
    },
    imageAlternativeMessageWithoutHomepage(): string {
      return `${this.companyHomePageUrlInputLabelComputed}入力後、画像が表示されます。`;
    },
    imageAlternativeMessageWithHomepage: (): string => '画像を取得できません。',
    /**
     * 登録済みのURLは保存で使われないため送らない。登録済みのURLが保存時の入力検査を通らない値でも、投稿を保存できるようにする
     */
    companyHomepageUrlToSave(): string {
      return this.isCompanyHomepageUrlRegistered ? '' : this.companyHomepageUrl;
    },
    hasImageAlternativeMessageComputed(): boolean {
      return StringUtil.isNotEmpty(this.imageAlternativeMessage);
    },
  },
  methods: {
    async open(
      parameter: SharedPostDialogParameter,
    ): Promise<SharedPostDialogResult | void> {
      this.isOpenDialog = true;
      const companyNumber = parameter.companyNumber;
      const companyName = parameter.companyName;
      this.postId = parameter.postId;
      this.companyNumber = companyNumber;
      this.companyName = companyName;
      this.showCompanyHomepage(
        parameter.companyHomepageUrl,
        parameter.companyImageUrl,
      );
      // 既存の投稿のホームページURLは、会社に登録されている値
      this.isCompanyHomepageUrlRegistered =
        this.isEditMode && StringUtil.isNotEmpty(parameter.companyHomepageUrl);
      this.remarks = parameter.remarks;
      this.updatedAt = parameter.updatedAt;
      this.postDetails = parameter.postDetails.map((x) => ({
        postDetailId: x.postDetailId,
        no1Content: x.no1Content,
        no1Division: x.no1Division,
      }));

      if (StringUtil.isNotEmpty(companyNumber)) {
        this.selectableCompanies = [
          {
            text: companyName,
            value: companyNumber,
            disabled: true,
            registeredHomepageUrl: parameter.companyHomepageUrl,
            registeredImageUrl: parameter.companyImageUrl,
          },
        ];
      } else {
        this.selectableCompanies = await this.getMatchedCompanies('');
      }

      return new Promise((resolve) => {
        this.resolveDialog = resolve;
      });
    },
    close(result?: SharedPostDialogResult): void {
      this.isOpenDialog = false;
      const resolve = this.resolveDialog;
      this.resolveDialog = null;
      this.clear();
      resolve?.(result);
    },
    async onClickedConfirmButton(): Promise<void> {
      let hasError = false;
      await this.$accessor.spinnerOverlay.open(async () => {
        try {
          if (StringUtil.isEmpty(this.postId)) {
            await this.calloutForNewPost();
            this.$accessor.snackBarInfo.open('投稿が完了しました。');
          } else {
            await this.calloutForExistingPost();
            this.$accessor.snackBarInfo.open('投稿の更新が完了しました。');
          }
        } catch {
          hasError = true;
        }
      });

      // レスポンスボディや投稿レスポンスが存在しない場合はエラーとみなしてダイアログを閉じない
      if (hasError) {
        return;
      }

      const result: SharedPostDialogResult = {
        postId: this.postId,
        companyNumber: this.companyNumber,
        companyName: this.companyName,
        companyHomepageUrl: this.companyHomepageUrl,
        companyImageUrl: this.companyImageUrl,
        remarks: this.remarks,
        updatedAt: this.updatedAt,
        postDetails: this.postDetails.map((x, index) => ({
          postDetailId: x.postDetailId || index,
          no1Content: x.no1Content,
          no1Division: x.no1Division,
        })),
      };
      this.close(result);
    },
    async calloutForNewPost() {
      const request: SharedPostPostRequest = {
        posts: [
          {
            companyNumber: this.companyNumber,
            companyName: this.companyName,
            companyHomepageUrl: this.companyHomepageUrlToSave,
            remarks: this.remarks,
            postDetails: this.postDetails.map((detail) => ({
              no1Content: detail.no1Content,
              no1Division: detail.no1Division,
            })),
          },
        ],
      };
      const response = await AjaxHelper.post<SharedPostPostResponse>(
        this.$axios,
        '/shared-posts/',
        request,
      );
      const responsePosts = response?.posts;
      if (response === null || ArrayUtil.isEmpty(responsePosts)) {
        throw new Error('api error');
      }

      this.showSavedPost((responsePosts as SharedPostPostResponseItem[])[0]);
    },
    async calloutForExistingPost() {
      const request: SharedPostPutRequest = {
        posts: [
          {
            id: this.postId,
            companyNumber: this.companyNumber,
            companyName: this.companyName,
            companyHomepageUrl: this.companyHomepageUrlToSave,
            remarks: this.remarks,
            postDetails: this.postDetails.map((detail) => ({
              no1Content: detail.no1Content,
              no1Division: detail.no1Division,
            })),
          },
        ],
      };
      const response = await AjaxHelper.put<SharedPostPutResponse>(
        this.$axios,
        `/shared-posts/${this.postId}`,
        request,
      );
      const responsePosts = response?.posts;
      if (response === null || ArrayUtil.isEmpty(responsePosts)) {
        throw new Error('api error');
      }

      this.showSavedPost((responsePosts as SharedPostPutResponseItem[])[0]);
    },
    // 登録済みの会社では、会社名・ホームページURL・画像が入力と違う値で保存されていることがあるため、保存後の値に置き換える
    showSavedPost(
      savedPost: SharedPostPostResponseItem | SharedPostPutResponseItem,
    ): void {
      this.postId = StringUtil.ifEmpty(savedPost.id);
      this.updatedAt = StringUtil.ifEmpty(savedPost.updatedAt);
      this.companyName = StringUtil.ifEmpty(savedPost.companyName);
      this.companyHomepageUrl = StringUtil.ifEmpty(
        savedPost.companyHomepageUrl,
      );
      this.companyImageUrl = StringUtil.ifEmpty(savedPost.companyImageUrl);
    },
    async onClickedCloseButton(): Promise<void> {
      const confirmDialog = this.$refs.confirmDialog as InstanceType<
        typeof ConfirmDialog
      >;
      const isConfirmed = await confirmDialog.open(
        '編集内容が破棄されます。よろしいですか。',
      );
      if (isConfirmed) {
        this.close();
      }
    },
    async onChangedSearchedCompanyText(text: string | null): Promise<void> {
      if (StringUtil.isNotEmpty(this.postId)) {
        return;
      }

      // 消去アイコンを押すとVuetifyは検索文字列をnullで通知する。nullはクエリに含まれず会社検索APIの入力検査で拒否されるため、空文字にする
      this.selectableCompanies = await this.getMatchedCompanies(
        StringUtil.ifEmpty(text),
      );
    },
    async onClickedAutocompleteClear(): Promise<void> {
      // 入力欄をクリアしているため、検索条件は空文字としている
      this.selectableCompanies = await this.getMatchedCompanies('');
    },
    async getMatchedCompanies(
      companyNameText: string,
    ): Promise<SelectItemAutoComplete[]> {
      this.isAutocompleteLoadingShown = true;

      const request = {
        companyName: companyNameText,
      };
      const response = await AjaxHelper.get<CompanyGetResponse>(
        this.$axios,
        '/companies/',
        request,
      );
      if (response === null) {
        return [];
      }

      const companyResonses = response.companies;
      const companies = companyResonses.map<SelectItemAutoComplete>((x) => ({
        // 会社検索APIは英数字を全角で返し、autocompleteは全角と半角を区別して絞り込むため、半角で入力しても候補に残るよう英数字・記号・空白を半角にする
        text: StringUtil.ifEmpty(x.name)
          .replace(/[Ａ-Ｚａ-ｚ０-９－．＆]/g, (char) =>
            String.fromCharCode(char.charCodeAt(0) - 0xfee0),
          )
          // eslint-disable-next-line no-irregular-whitespace
          .replace(/　/g, ' '),
        value: StringUtil.ifEmpty(x.number),
        disabled: x.isPostedByLoginUser || false,
        subtitle: x.isPostedByLoginUser ? '自分の投稿があります' : undefined,
        registeredHomepageUrl: StringUtil.ifEmpty(x.homepageUrl),
        registeredImageUrl: StringUtil.ifEmpty(x.imageUrl),
      }));

      this.isAutocompleteLoadingShown = false;
      return companies;
    },
    // 選択中の値が候補から見つからないと、Vuetifyは値そのもの（入力欄を空にした直後はnull）を渡して項目を作るため、候補のときだけ値を返す
    companyItemProps(item: SelectItemAutoComplete | string | null) {
      return typeof item === 'object' && item !== null
        ? { disabled: item.disabled, subtitle: item.subtitle }
        : {};
    },
    onClickedCompany(selectedCompanyNumber: string) {
      const selectedCompanySelectItem = this.selectableCompanies.find(
        (x) => x.value === selectedCompanyNumber,
      );
      const selectedCompanyName = selectedCompanySelectItem?.text;
      this.companyName = StringUtil.ifEmpty(selectedCompanyName);
      this.companyNumber = selectedCompanyNumber;
      const registeredHomepageUrl = StringUtil.ifEmpty(
        selectedCompanySelectItem?.registeredHomepageUrl,
      );
      const registeredImageUrl = StringUtil.ifEmpty(
        selectedCompanySelectItem?.registeredImageUrl,
      );
      this.selectableCompanies = [
        {
          text: this.companyName,
          value: this.companyNumber,
          disabled: false,
          registeredHomepageUrl,
          registeredImageUrl,
        },
      ];

      const wasCompanyHomepageUrlRegistered =
        this.isCompanyHomepageUrlRegistered;
      this.isCompanyHomepageUrlRegistered = StringUtil.isNotEmpty(
        registeredHomepageUrl,
      );
      if (this.isCompanyHomepageUrlRegistered) {
        this.showCompanyHomepage(registeredHomepageUrl, registeredImageUrl);
      } else if (wasCompanyHomepageUrlRegistered) {
        // 表示中のURLと画像は直前に選んでいた会社の登録内容であるため、消して入力できるようにする
        this.showCompanyHomepage('', '');
      }
    },
    showCompanyHomepage(homepageUrl: string, imageUrl: string): void {
      this.companyHomepageShownCount++;
      const hasHomePage = StringUtil.isNotEmpty(homepageUrl);
      const hasImage = StringUtil.isNotEmpty(imageUrl);
      const hasHomePageNoImage = hasHomePage && !hasImage;
      const hasNoHomePageNoImage = !(hasHomePage || hasImage);
      this.imageAlternativeMessage = hasHomePageNoImage
        ? this.imageAlternativeMessageWithHomepage
        : hasNoHomePageNoImage
          ? this.imageAlternativeMessageWithoutHomepage
          : '';
      this.companyHomepageUrl = homepageUrl;
      this.companyImageUrl = imageUrl;
    },
    onClickedNo1ContentDeleteButton(detailIndex: number): void {
      this.postDetails.splice(detailIndex, 1);
    },
    onClickedNo1ContentAddButton() {
      const firstNo1Division = ArrayUtil.isNotEmpty(this.no1Divisions)
        ? this.no1Divisions[0].value
        : '';
      this.postDetails.push({
        postDetailId: this.postDetails.length,
        no1Content: '',
        no1Division: firstNo1Division,
      });
    },
    async onBluredCompanyHomePageUrl() {
      // 登録済みのURLでは、登録済みの画像を表示したままにする
      if (this.isCompanyHomepageUrlRegistered) {
        return;
      }

      if (StringUtil.isEmpty(this.companyHomepageUrl)) {
        this.imageAlternativeMessage =
          this.imageAlternativeMessageWithoutHomepage;
        this.companyImageUrl = '';
        return;
      }

      const shownCountAtRequest = this.companyHomepageShownCount;
      this.isImageLoadingShown = true;
      this.imageAlternativeMessage = this.imageAlternativeMessageWithHomepage;
      const parameterQuery: OpenGraphGetRequest = {
        pageUris: [this.companyHomepageUrl],
      };
      const result = await AjaxHelper.get<OpenGraphGetResponse>(
        this.$axios,
        '/open-graph/',
        parameterQuery,
      );
      this.isImageLoadingShown = false;
      // 取得を待つ間に会社を選んで入力欄のURLと画像が置き換わったときは、置き換えた後の表示を残す
      if (shownCountAtRequest !== this.companyHomepageShownCount) {
        return;
      }
      // 会社URLを入力したがOG画像を取得できない時は画像URLをクリアする
      if (result === null) {
        this.companyImageUrl = '';
        return;
      }

      const results = result.openGraphList;
      if (ArrayUtil.isEmpty(results)) {
        this.companyImageUrl = '';
        return;
      }

      this.imageAlternativeMessage = '';
      this.companyImageUrl = StringUtil.ifEmpty(results[0].imageUri);
    },
    clear(): void {
      this.selectableCompanies = [];
      this.isAutocompleteLoadingShown = false;
      this.imageAlternativeMessage = '';
      this.isImageLoadingShown = false;
      this.isCompanyHomepageUrlRegistered = false;

      this.postId = '';
      this.companyNumber = '';
      this.companyName = '';
      this.companyHomepageUrl = '';
      this.companyImageUrl = '';
      this.remarks = '';
      this.postDetails = [
        {
          postDetailId: 0,
          no1Content: '',
          no1Division: '',
        },
      ];
    },
  },
});
</script>

<style lang="sass" scoped>
.required
  color: red
</style>
